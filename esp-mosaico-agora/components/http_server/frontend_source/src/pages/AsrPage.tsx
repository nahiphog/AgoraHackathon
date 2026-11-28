import { createEffect, createSignal, Show, type Component } from 'solid-js';
import type { AppConfig } from '../api/client';
import { createConfigTab } from '../state/configTab';
import { TabShell } from '../components/layout/TabShell';
import { PageHeader } from '../components/ui/PageHeader';
import { StaticConfigBlock } from '../components/ui/ConfigBlocks';
import { TextInput } from '../components/ui/FormField';
import { SavePanel } from '../components/ui/SavePanel';
import { Banner } from '../components/ui/Banner';
import { Button } from '../components/ui/Button';
import { t } from '../i18n';
import { pushToast } from '../state/toast';

type PresetKey = 'qwen' | 'trial' | 'agora';

type AsrForm = {
  asr_provider: string;
  asr_endpoint_provider: string;
  asr_api_key: string;
  asr_workspace_id: string;
  asr_language_hint: string;
  asr_model: string;
  asr_endpoint: string;
  agora_app_id: string;
  agora_token: string;
  agora_channel: string;
  agora_uid: string;
};

const PRESETS: Record<PresetKey, Omit<AsrForm, 'asr_api_key' | 'asr_workspace_id' | 'agora_app_id' | 'agora_token'>> = {
  qwen: {
    asr_provider: 'qwen',
    asr_endpoint_provider: 'static',
    asr_language_hint: 'zh',
    asr_model: 'fun-asr-realtime',
    asr_endpoint: 'wss://dashscope.aliyuncs.com/api-ws/v1/inference',
    agora_channel: 'mosaico-voice',
    agora_uid: '0',
  },
  trial: {
    asr_provider: 'qwen',
    asr_endpoint_provider: 'trial',
    asr_language_hint: 'zh',
    asr_model: 'device-asr',
    asr_endpoint: '',
    agora_channel: 'mosaico-voice',
    agora_uid: '0',
  },
  agora: {
    asr_provider: 'agora',
    asr_endpoint_provider: 'static',
    asr_language_hint: 'zh',
    asr_model: '',
    asr_endpoint: '',
    agora_channel: 'mosaico-voice',
    agora_uid: '0',
  },
};

export const AsrPage: Component = () => {
  const tab = createConfigTab<AsrForm>({
    tab: 'asr',
    groups: ['asr', 'agora'],
    toForm: (config: Partial<AppConfig>) => ({
      asr_provider: config.asr_provider ?? 'qwen',
      asr_endpoint_provider: config.asr_endpoint_provider || 'static',
      asr_api_key: config.asr_api_key ?? '',
      asr_workspace_id: config.asr_workspace_id ?? '',
      asr_language_hint: config.asr_language_hint ?? 'zh',
      asr_model: config.asr_model ?? 'fun-asr-realtime',
      asr_endpoint: config.asr_endpoint ?? '',
      agora_app_id: config.agora_app_id ?? '',
      agora_token: config.agora_token ?? '',
      agora_channel: config.agora_channel ?? 'mosaico-voice',
      agora_uid: config.agora_uid ?? '0',
    }),
    fromForm: (form) => ({
      asr_provider: form.asr_provider.trim(),
      asr_endpoint_provider: form.asr_endpoint_provider.trim(),
      asr_api_key: form.asr_api_key.trim(),
      asr_workspace_id: form.asr_workspace_id.trim(),
      asr_language_hint: form.asr_language_hint.trim(),
      asr_model: form.asr_model.trim(),
      asr_endpoint: form.asr_endpoint.trim(),
      agora_app_id: form.agora_app_id.trim(),
      agora_token: form.agora_token.trim(),
      agora_channel: form.agora_channel.trim(),
      agora_uid: form.agora_uid.trim(),
    }),
  });
  const [validationError, setValidationError] = createSignal<string | null>(null);
  const [selectedPreset, setSelectedPreset] = createSignal<PresetKey | null>(null);

  createEffect(() => {
    void tab.form.asr_provider;
    void tab.form.asr_endpoint_provider;
    void tab.form.asr_api_key;
    void tab.form.asr_workspace_id;
    void tab.form.asr_language_hint;
    void tab.form.asr_model;
    void tab.form.asr_endpoint;
    void tab.form.agora_app_id;
    void tab.form.agora_token;
    void tab.form.agora_channel;
    void tab.form.agora_uid;
    setValidationError(null);
  });

  const applyPreset = (key: PresetKey) => {
    const preset = PRESETS[key];
    if (key === 'trial') {
      tab.setForm('asr_api_key', '');
    }
    tab.setForm('asr_provider', preset.asr_provider);
    tab.setForm('asr_endpoint_provider', preset.asr_endpoint_provider);
    tab.setForm('asr_language_hint', preset.asr_language_hint);
    tab.setForm('asr_model', preset.asr_model);
    tab.setForm('asr_endpoint', preset.asr_endpoint);
    tab.setForm('agora_channel', preset.agora_channel);
    tab.setForm('agora_uid', preset.agora_uid);
    setSelectedPreset(key);
  };

  const handleSave = async () => {
    const required: Array<[string, string]> = [
      [tab.form.asr_provider, t('asrProvider') as string],
    ];
    if (tab.form.asr_provider === 'agora') {
      required.push(
        [tab.form.agora_app_id, t('agoraAppId') as string],
        [tab.form.agora_channel, t('agoraChannel') as string],
      );
    } else {
      required.push([tab.form.asr_model, t('asrModel') as string]);
      if (!tab.form.asr_endpoint_provider || tab.form.asr_endpoint_provider === 'static') {
        required.push(
          [tab.form.asr_endpoint, t('asrEndpoint') as string],
          [tab.form.asr_api_key, t('asrApiKey') as string],
        );
      }
    }
    const missing = required.filter(([value]) => !value.trim()).map(([, label]) => label);
    if (missing.length > 0) {
      const message = (t('asrValidationRequiredFields') as string).replace(
        '{fields}',
        missing.join(' / '),
      );
      setValidationError(message);
      pushToast(message, 'error', 5000);
      return;
    }
    await tab.save();
  };

  return (
    <TabShell>
      <PageHeader title={t('navAsr') as string} description={t('asrSection') as string} />
      <Show when={validationError() ?? tab.error()}>
        <div class="px-5 pt-4">
          <Banner kind="error" message={validationError() ?? tab.error() ?? undefined} />
        </div>
      </Show>
      <div class="divide-y divide-[var(--color-border-subtle)] mt-2">
        <StaticConfigBlock title={t('asrPresets') as string}>
          <div class="flex flex-wrap gap-2 pt-2">
            <Button
              size="sm"
              variant="secondary"
              active={selectedPreset() === 'qwen'}
              onClick={() => applyPreset('qwen')}
            >
              {t('asrProviderQwen')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              active={selectedPreset() === 'trial'}
              onClick={() => applyPreset('trial')}
            >
              {t('asrProviderTrial')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              active={selectedPreset() === 'agora'}
              onClick={() => applyPreset('agora')}
            >
              Agora
            </Button>
          </div>
        </StaticConfigBlock>
        <StaticConfigBlock title={t('asrSection') as string}>
          <div class="grid gap-3 sm:grid-cols-2 pt-2">
            <TextInput
              label={t('llmEndpointProvider')}
              value={tab.form.asr_endpoint_provider}
              onInput={(event) => tab.setForm('asr_endpoint_provider', event.currentTarget.value)}
            />
            <TextInput
              label={t('asrProvider')}
              value={tab.form.asr_provider}
              onInput={(event) => tab.setForm('asr_provider', event.currentTarget.value)}
            />
            <TextInput
              type="password"
              label={t('asrApiKey')}
              value={tab.form.asr_api_key}
              onInput={(event) => tab.setForm('asr_api_key', event.currentTarget.value)}
            />
            <TextInput
              label={t('asrWorkspace')}
              value={tab.form.asr_workspace_id}
              onInput={(event) => tab.setForm('asr_workspace_id', event.currentTarget.value)}
            />
            <TextInput
              label={t('asrLanguage')}
              value={tab.form.asr_language_hint}
              onInput={(event) => tab.setForm('asr_language_hint', event.currentTarget.value)}
            />
            <TextInput
              label={t('asrModel')}
              value={tab.form.asr_model}
              onInput={(event) => tab.setForm('asr_model', event.currentTarget.value)}
            />
            <TextInput
              type="url"
              label={t('asrEndpoint')}
              value={tab.form.asr_endpoint}
              onInput={(event) => tab.setForm('asr_endpoint', event.currentTarget.value)}
            />
          </div>
        </StaticConfigBlock>
        <StaticConfigBlock title={t('agoraSection') as string}>
          <div class="grid gap-3 sm:grid-cols-2 pt-2">
            <TextInput
              label={t('agoraAppId')}
              value={tab.form.agora_app_id}
              onInput={(event) => tab.setForm('agora_app_id', event.currentTarget.value)}
            />
            <TextInput
              type="password"
              label={t('agoraToken')}
              value={tab.form.agora_token}
              onInput={(event) => tab.setForm('agora_token', event.currentTarget.value)}
            />
            <TextInput
              label={t('agoraChannel')}
              value={tab.form.agora_channel}
              onInput={(event) => tab.setForm('agora_channel', event.currentTarget.value)}
            />
            <TextInput
              label={t('agoraUid')}
              value={tab.form.agora_uid}
              onInput={(event) => tab.setForm('agora_uid', event.currentTarget.value)}
            />
          </div>
        </StaticConfigBlock>
      </div>
      <SavePanel
        dirty={tab.dirty()}
        saving={tab.saving()}
        onSave={() => handleSave().catch(() => undefined)}
        onDiscard={tab.discard}
        note={t('restartHint') as string}
      />
    </TabShell>
  );
};
