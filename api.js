import { getApiKey } from './config.js';

// Using the official SDK structure for Gemini 3 as requested
// We'll use a dynamic import or the vendored script
// Since we are in a Chrome Extension sidepanel (module), we can import from the vendor file
import { GoogleGenerativeAI } from './vendor/genai.js';

async function getModel() {
  const apiKey = await getApiKey();
  const genAI = new GoogleGenerativeAI(apiKey);
  // Using the gemini-3-flash-preview model as shown in the screenshot
  return genAI.getGenerativeModel({ model: "gemini-3-flash-preview" });
}

export async function processEntity(textContext) {
  try {
    const model = await getModel();
    const prompt = `
You are an intelligent knowledge extraction engine.
The user has dropped the following content into their graph:
"${textContext}"

Task:
1. Identify the core entity in this content.
2. Classify its type (e.g., Person, Concept, Technology, Article, Product, Note).
3. Summarize it into a concise node property (max 2 sentences).
4. Extract 1-3 relevant tags.

Respond ONLY with a valid JSON object in this format:
{
  "label": "Entity Name",
  "type": "Concept",
  "summary": "Brief summary...",
  "tags": ["tag1", "tag2"]
}
`;
    // Following the interaction pattern suggested by the Gemini 3 SDK
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const rawText = response.text();
    
    const jsonStr = rawText.replace(/```json/g, "").replace(/```/g, "").trim();
    try {
      return JSON.parse(jsonStr);
    } catch(err) {
      console.error("Failed to parse JSON from Gemini:", jsonStr);
      return null;
    }
  } catch (err) {
    if (err.status === 429) {
       console.error("429 Rate Limit hit. Please wait a moment before trying again.");
    }
    console.error("Extraction error:", err);
    return null;
  }
}

export async function getEmbedding(text) {
  const apiKey = await getApiKey();
  const genAI = new GoogleGenerativeAI(apiKey);
  
  // Try multiple common embedding models as fallbacks to handle regional/tier availability
  const modelsToTry = ["text-embedding-004", "embedding-001", "text-embedding-001"];
  
  for (const modelName of modelsToTry) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.embedContent(text);
      if (result && result.embedding && result.embedding.values) {
        console.log(`Success with embedding model: ${modelName}`);
        return result.embedding.values;
      }
    } catch (err) {
      console.warn(`Model ${modelName} failed or returned 404, trying next...`, err);
    }
  }
  
  console.error("All embedding models failed. Semantic linking will be disabled for this node.");
  return null;
}

export async function compareNodes(nodeA, nodeB) {
  try {
    const model = await getModel();
    const prompt = `Contrast these two entities briefly:
Entity 1: ${nodeA.label} (${nodeA.summary})
Entity 2: ${nodeB.label} (${nodeB.summary})
What is the relationship or main difference? Very concise (1-2 sentences).`;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    return response.text();
  } catch(e) {
    return "Error generating contrast.";
  }
}

export async function checkEntityResolution(newEntityObj, existingNodesInfo) {
  if (existingNodesInfo.length === 0) return { isDuplicate: false };
  try {
    const model = await getModel();
    const existingList = existingNodesInfo.map(n => `- ID: ${n.id}, Label: ${n.label}`).join('\n');
    const prompt = `
New entity: Label: "${newEntityObj.label}", Type: "${newEntityObj.type}"
Existing entities:
${existingList}

Are any existing entities semantically equivalent to the new one? (e.g. "Sundar Pichai" & "Google CEO")
If YES, output ONLY JSON: {"isDuplicate": true, "matchId": "existing_id"}
If NO, output ONLY JSON: {"isDuplicate": false}
`;
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const str = response.text().replace(/```json/g, "").replace(/```/g, "").trim();
    return JSON.parse(str);
  } catch(e) {
    return { isDuplicate: false };
  }
}
