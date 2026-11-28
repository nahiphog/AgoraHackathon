# Physical AI Hackathon — Team Ideas

Thirty brainstorms for discussion. No project selected. Hardware dependencies must be verified.

## Social Impact

Use conversational AI and physical devices to make life safer, easier, more accessible or more sustainable. Start with a specific beneficiary and a concrete improvement.

### AccessBell ★ — An accessible service counter

A visitor explains their needs by voice. The device clarifies the request and alerts the appropriate staff member.

- **Demo:** Request step-free access and receive a spoken acknowledgement from staff.
- **Needs:** Voice device and staff dashboard; RTC for staff assistance.
- **Build note:** Complete the staff-response loop so this feels like a useful service, not just a request form.

### CareCheck ★ — A household task companion

Help someone complete a routine such as preparing to leave home, checking sensor states for an open door or a forgotten item.

- **Demo:** Walk through a departure checklist and catch an open door before leaving.
- **Needs:** Door/contact sensor or tagged objects.
- **Build note:** Keep the routine bounded and distinguish measured facts from user confirmations.

### SortSpeak ★ — A conversational waste station

Ask about an item’s material and contamination, then light the appropriate bin and explain the choice.

- **Demo:** Describe a food container, answer a clarification and watch the correct bin light up.
- **Needs:** LEDs; optional camera.
- **Build note:** Sensing and clarification need to add substance beyond familiar recycling advice.

### RepairBuddy — Guidance at a repair station

Guide a user through a bounded repair task, using buttons or sensors to check progress.

- **Demo:** Diagnose a disconnected low-voltage circuit and confirm that the repaired circuit works.
- **Needs:** A simple, safe demonstration circuit.
- **Build note:** Choose one fault and one repair sequence that can be repeated reliably.

### WaterWise — A leak reporting assistant

A water sensor starts a conversation to distinguish a spill from an ongoing leak, then alerts maintenance with readings and the user’s answer.

- **Demo:** Trigger a wet sensor, clarify the situation and show the maintenance report.
- **Needs:** Water sensor and maintenance dashboard.
- **Build note:** Make the physical trigger and the recorded evidence visible.

### QuietSpace — A sensory comfort assistant

Measure noise and light, ask about comfort preferences, and suggest or activate an adjustment.

- **Demo:** Request a calmer environment and see the light intensity decrease.
- **Needs:** Light/noise sensing; optional controllable light.
- **Build note:** Let the user define comfort rather than treating one setting as right for everyone.

### CommunityRelay — A neighbourhood help point

Turn a spoken resident request into a structured task and connect the resident to a volunteer through RTC.

- **Demo:** Ask for help carrying groceries and receive a volunteer acknowledgement.
- **Needs:** Voice terminal and volunteer interface.
- **Build note:** Demonstrate the complete handoff, including confirmation that help was accepted.

### HeatBuddy — Worker heat awareness

Combine environmental readings with spoken check-ins and prompts to follow a configured break protocol.

- **Demo:** Raise a demonstration reading, trigger a check-in and notify a supervisor.
- **Needs:** Temperature/humidity sensor.
- **Build note:** Show configured workplace guidance, not an automated medical assessment.

### BorrowBox — An accessible equipment library

Ask to borrow an item, receive usage guidance, open the right compartment and record its return.

- **Demo:** Borrow a tool by voice, open its compartment and return it to close the transaction.
- **Needs:** Servo/lock and return sensor.
- **Build note:** Use one compartment and one item for a dependable prototype.

### GardenGuardian — A community garden caretaker

Explain soil moisture readings and run a small irrigation demonstration after user confirmation.

- **Demo:** Ask why a plant needs attention, hear the reading and approve watering.
- **Needs:** Soil sensor and pump.
- **Build note:** Make the measurement and confirmation step clear; use a controlled water setup.

## Best Innovation

Create an original use case or unexpected combination of Physical AI, Conversational AI and hardware. Make a physical change alter what the agent understands or does.

### MysteryCircuit ★ — A circuit that explains itself

The agent examines measured circuit states, suggests a diagnostic test and updates its explanation when the learner fixes the fault.

- **Demo:** Ask why a circuit is failing, perform the suggested repair and hear confirmation from new readings.
- **Needs:** Simple circuit and electrical sensing.
- **Build note:** Wiring and reliable measurements are the main schedule risk. Best when electronics already work.

### Object Theatre ★ — Give objects conversational roles

Tagged props become characters whose dialogue changes when objects move or interact on a stage.

- **Demo:** A bridge and a river negotiate a flood scenario as the props are rearranged.
- **Needs:** RFID/NFC or another object-identification method.
- **Build note:** The story should visibly respond to physical state, rather than just play prerecorded lines.

### Intent-to-Experiment ★ — A voice-controlled science bench

Turn a spoken question into a bounded experiment, gather readings and explain the result aloud.

- **Demo:** Ask how distance changes brightness, run the supported experiment and hear a measured explanation.
- **Needs:** Light sensor and controllable LED; supported distance adjustment.
- **Build note:** Keep experiments predictable and actuator integration small.

### TeachByTalk — Teach a device a new routine

Verbally define a routine, demonstrate desired settings and invoke the saved routine without changing code.

- **Demo:** Teach “focus mode,” then use the phrase to set a light and timer.
- **Needs:** LEDs/buttons; optional additional actuators.
- **Build note:** Support a small set of safe actions and show that the routine was actually saved.

### Negotiating Appliances — Devices share a power budget

Two devices explain competing needs and negotiate which can operate within a simulated energy limit.

- **Demo:** Request both devices, hear the trade-off and watch the chosen load activate.
- **Needs:** Two loads or clearly labelled LED representations.
- **Build note:** Label the energy model as simulated and make the arbitration understandable.

### EscapeRoom Director — A responsive physical puzzle

An AI host observes switch and object states, gives contextual hints and adapts the story to player actions.

- **Demo:** Solve a puzzle in an unusual order and receive a relevant response instead of a fixed script.
- **Needs:** Buttons, sensors, LEDs or servo.
- **Build note:** Keep one puzzle state machine reliable before adding narrative complexity.

### SoundSculptor — Shape physical art through conversation

Describe a mood, see movement or light change, then refine the result through dialogue.

- **Demo:** Ask for a calmer sculpture, then adjust its rhythm and brightness by voice.
- **Needs:** Servo or LED array.
- **Build note:** Show meaningful refinement across turns, not just keyword-to-colour mapping.

### TimeCapsule Objects — Memories attached to things

Touch or place an object to record and retrieve spoken stories associated with it.

- **Demo:** Place an object and have a contextual conversation about its recorded story.
- **Needs:** Tags or identifiable docking positions.
- **Build note:** Differentiate contextual conversation from simple audio playback.

### RobotWitness — Explain a physical event

Observe the order of sensor events and answer questions with an evidence-linked timeline.

- **Demo:** Distinguish “door opened, then item removed” from the reverse sequence.
- **Needs:** Two or more sensors.
- **Build note:** Ground explanations in the actual event log and acknowledge what was not sensed.

### RemoteHands — Conversational remote collaboration

A remote expert joins through RTC while an agent tracks steps and controls physical indicators for the local participant.

- **Demo:** Connect an expert to a local task and illuminate the next component to work on.
- **Needs:** Remote participant, LEDs and optional camera.
- **Build note:** Show how the agent assists the human expert instead of duplicating a video call.

## Best Human-AI Experience

The specific brief: help city council officers inspecting shops capture evidence and record findings about licences, hygiene and signboards. Keep every finding linked to its supporting photo.

### InspectMate ★ — Hands-free inspection recording

An officer speaks a finding, captures a photo and receives a spoken confirmation. The record links that finding to the exact image.

- **Demo:** Record a blocked shop exit, answer which exit, then correct a detail by voice while the report updates.
- **Needs:** Photo capture and voice device.
- **Build note:** Strong initial choice with EvidenceLock and GapCheck. Make physical capture central, not just transcription.

### EvidenceLock ★ — Prevent mismatched evidence

Confirm which photo supports which finding before saving the evidence record.

- **Demo:** Capture two similar photos and correct an incorrect association by voice.
- **Needs:** Photo capture and evidence interface.
- **Build note:** Keep the selected image and finding visible during confirmation.

### GapCheck ★ — Catch incomplete findings on-site

Detect missing details and ask one useful follow-up, such as which area or whether signboard text can be photographed.

- **Demo:** Turn an incomplete observation into a complete record with one targeted question.
- **Needs:** Structured checklist and photos.
- **Build note:** Avoid excessive questioning; ask only for information needed to complete the finding.

### Walk-and-Talk Checklist — An inspection that follows the officer

Guide licence, hygiene and signboard checks while accepting interruptions and out-of-order observations.

- **Demo:** Switch inspection sections naturally, then resume without losing progress.
- **Needs:** Voice device and photo capture.
- **Build note:** Track completed and pending checks explicitly.

### Inspection Replay — Review before leaving the shop

Read findings one by one, display their associated images and accept spoken corrections.

- **Demo:** Ask for a summary, spot a mistaken location and correct it before finalising.
- **Needs:** Dashboard and voice device.
- **Build note:** Preserve the link between each spoken finding and its evidence.

### Multilingual Field Notes — Speak naturally, review a clear report

Accept supported languages or mixed-language speech, retain the original recording and draft a standardised report for review.

- **Demo:** Dictate a finding in supported mixed-language speech, then review and correct the structured draft.
- **Needs:** Verified ASR and language support.
- **Build note:** Test actual language performance; the officer confirms the final wording.

### Measure-and-Explain — Put measurements beside the evidence

Attach a physical measurement, spoken observation and photo to a single finding.

- **Demo:** Capture a temperature reading together with the inspected location and supporting photo.
- **Needs:** Suitable sensor and camera.
- **Build note:** Keep readings descriptive; do not invent regulatory thresholds or violation conclusions.

### TeamInspect — Two officers, one inspection

Combine observations into a shared timeline with author and location labels, flagging duplicates or conflicts for review.

- **Demo:** Two officers record different areas and resolve a duplicated finding.
- **Needs:** Two clients/devices.
- **Build note:** Limit concurrency complexity and make authorship clear.

### Supervisor-in-the-Loop — A second opinion with context

Connect an officer to a supervisor through Agora RTC, show the relevant photo and finding, and attach the guidance to the record.

- **Demo:** Ask for a second opinion without retelling the whole inspection.
- **Needs:** Supervisor client and photo-sharing interface.
- **Build note:** Keep the officer responsible for confirming the finding and any conclusion.

### ReturnVisit — Follow-up with comparable evidence

Retrieve a previous finding, guide a comparable new photo and record the officer’s assessment of what changed.

- **Demo:** Revisit a seeded issue, capture new evidence and review the before/after record.
- **Needs:** Seeded previous inspection and new photos.
- **Build note:** Clearly distinguish the officer’s assessment from an automated visual guess.

## Shared requirements

Submission: November 28, 2026 at 3:30 PM. Repository, README, maximum two-minute demo video, architecture overview, Agora explanation and exactly one track. Round 1 judges do not run code. Finals: three-minute pitch plus two-minute Q&A. Physical AI execution: 25%; Agora integration, reliability, innovation, social impact and presentation: 15% each.

Initial shortlist: InspectMate with EvidenceLock and GapCheck; MysteryCircuit; AccessBell; Intent-to-Experiment; SortSpeak.

Source: [Participant handbook](https://www.canva.com/design/DAHaZPA1tVw/9AQni-Er5oBlhfzI521caQ/view). Independent team brainstorm; no novelty or device-capability claims.
