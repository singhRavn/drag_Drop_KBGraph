# Drag-and-Drop Knowledge Graph

A powerful Chrome Extension sidepanel that uses Gemini 2.0 Flash and local Vector embeddings to automatically build an intelligent Knowledge Graph from anything you drag and drop into it.

## Features
- **Intelligent Capture & Extraction:** Drag text, links, or drop images into the active zone. Gemini will analyze it, summarize it, and classify it automatically.
- **Local Embedded Semantic Search:** Each node's embedding is locally cached using your client Vector schema, enabling contextual suggestions and autonomous connecting.
- **Entity Resolution:** Never create duplicate topics twice. Evaluates semantic equivalence automatically.
- **Contrast Mode:** Select any two items to instantly generate an AI comparison answering differences and relationships.
- **Time Travel (Temporal Snapshots):** Use the slider to rewind time and see exactly how your research built up over the months.
- **Faded Memory:** Topics unaccessed to for a week automatically shrink intuitively. Unused long-term objects are removed from main link views.
- **Local-First Privacy:** All node/edges are stored locally through IndexedDB.

## Installation / Setup
1. Update your API Key: Open the `.env` file and replace `dummy_value_replace_me` with your Google generative AI API key.
2. Open Google Chrome.
3. Go to `chrome://extensions`.
4. Enable **Developer mode** in the top right.
5. Click **Load unpacked** and select the folder of this project (`/Drag-and-Drop Knowledge Graph`).
6. Click the extension icon in your toolbar, and the Sidepanel will open.

## Tech Stack
- Manifest V3 standard
- Vanilla JavaScript & ES Modules
- D3 Force Graph (`force-graph.js`)
- Local IndexedDB wrapper via Dexie (`dexie.js`)
- Gemini 3 Flash Preview API (Direct SDK usage for entity processing and semantic vectors)
