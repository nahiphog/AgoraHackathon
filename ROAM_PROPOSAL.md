# Proposal: Roam — A Travel Companion Inspired by *Her*

**Concept:** A voice-based companion on ESP-MOSAICO that helps travellers discover places, ask questions, and adapt their journey through natural conversation.

**Proposed track:** Human-AI Experience  
**Track eligibility:** To confirm with organisers. Our existing project notes describe a council shop-inspection requirement for this category; this proposal assumes a broader travel-companion entry is permitted.

## The experience we want to create

Travelling through an unfamiliar city often means repeatedly switching between maps, searches, and translation apps. We want travellers to spend more time experiencing their surroundings while still feeling informed and supported.

Inspired by Samantha in *Her*, Roam would offer an attentive conversational presence: remembering what the traveller enjoys, answering follow-up questions, and adjusting suggestions when their needs change.

**Our pitch:**

> “A pocket travel companion that learns what you enjoy, shares the stories around you, and helps you explore at your own pace.”

## Core features

| Feature | Traveller benefit | Demo scope |
|---|---|---|
| Natural voice conversation | Ask questions without typing or repeatedly explaining context. | Spoken questions, replies, and contextual follow-ups. |
| Landmark discovery | Understand the places around you. | One landmark with curated, verified information. |
| Personal preferences | Receive relevant stories and suggestions. | Remember one stated interest during the session. |
| Adaptive suggestions | Change plans when energy, time, or interests change. | Respond to “I’m tired” with a nearby rest-stop option. |
| Simple visual feedback | Understand what the companion is doing. | Listening/speaking status, landmark name, and next action. |

Future extensions could include multilingual assistance, photo identification, live routing, and an optional travel journal.

## Simple ESP-MOSAICO demo

**Scenario:** A visitor explores a landmark, expresses an interest in architecture, then asks for a less tiring next stop.

**Target demo length:** Two to three minutes.

1. **Start the conversation.**  
   The traveller taps the device and says:  
   *“I like architecture, and I have half an hour to explore.”*  
   Roam acknowledges these preferences and retains them for the session.

2. **Discover a landmark.**  
   The traveller selects the demo landmark on screen and asks:  
   *“What’s interesting about this building?”*  
   Roam gives a short explanation focused on architecture.

3. **Ask a follow-up.**  
   *“Why was it designed that way?”*  
   Roam answers using the existing conversation context.

4. **Change the plan.**  
   *“I’m getting tired. Can we take a break?”*  
   Roam offers a preselected nearby rest stop and asks whether the traveller wants to go there.

5. **Show the next action.**  
   The screen displays the rest-stop card. Roam briefly explains why it matches the traveller’s request.

**Demo boundary:** Use a fixed location and curated destination data, clearly labelled as a demonstration. Camera recognition and live navigation are optional additions after the core conversation works.

## How it works

**ESP-MOSAICO → Wi-Fi → Agora voice connection → cloud AI + curated place information → spoken response and screen update**

- **ESP-MOSAICO:** Captures speech, plays replies, and displays simple controls and information.
- **Agora:** Provides the real-time voice connection.
- **Backend:** Manages the conversation, session preferences, and access to place information.
- **Demo dataset:** Contains one landmark, its verified story, and one nearby rest-stop option.

First, verify audio capture, playback, connectivity, and the available Agora example on our actual board. The conversational AI runs in the cloud.

## Why it demonstrates Human-AI Experience

The defining moment is the companion responding appropriately when the traveller’s needs change.

We would demonstrate:

- **Continuity:** Follow-up questions retain context.
- **Personal relevance:** Stories reflect an explicitly stated interest.
- **User control:** The companion offers choices and accepts corrections.
- **Transparency:** It identifies itself as AI and acknowledges missing information.
- **Attention to the surroundings:** Replies stay brief so the traveller can keep exploring.

We would borrow the film’s warmth and attentiveness while designing the companion to support real-world discovery and human interaction.

## Success criteria

The demo succeeds if a traveller can complete the conversation, ask a contextual follow-up, and receive an appropriately adapted suggestion without restarting or re-entering their preferences.

**Team decision:** Agree on the target traveller and demo landmark, confirm track eligibility, then build the voice-and-context loop before adding camera recognition or live routes.

