import { processEntity, getEmbedding, checkEntityResolution, compareNodes } from './api.js';
import * as db from './db.js';

let graph;
let graphData = { nodes: [], links: [] };
let mode = 'normal'; // 'normal' | 'contrast'
let selectedNodesForContrast = [];
let maxTimestamp = Date.now();
let minTimestamp = Date.now() - 30*24*60*60*1000;
let timeTravelMax = Date.now();

async function initGraph() {
  const data = await db.getAllData();
  
  // Format for ForceGraph
  graphData.nodes = data.nodes.map(n => ({
    id: n.id,
    name: n.label,
    group: n.type,
    val: 1,
    summary: n.summary
  }));
  
  graphData.links = data.edges.map(e => ({
    source: e.source,
    target: e.target,
    name: e.label
  }));

  
  if (data.nodes.length > 0) {
    minTimestamp = Math.min(...data.nodes.map(n => n.timestamp));
    maxTimestamp = Math.max(...data.nodes.map(n => n.timestamp));
  }
  timeTravelMax = maxTimestamp;

  const container = document.getElementById('graph-container');
  // Use global ForceGraph from the vendor script
  graph = window.ForceGraph()(container)
    .graphData(graphData)
    .nodeAutoColorBy('group')
    .nodeCanvasObject((node, ctx, globalScale) => {
      const label = node.name;
      const fontSize = 14 / globalScale;
      ctx.font = `${fontSize}px var(--font-family, sans-serif)`;
      const textWidth = ctx.measureText(label).width;
      const bckgDimensions = [textWidth, fontSize].map(n => n + fontSize * 0.4);

      ctx.fillStyle = node.color || '#6366f1';
      ctx.beginPath();
      ctx.roundRect 
        ? ctx.roundRect(node.x - bckgDimensions[0] / 2, node.y - bckgDimensions[1] / 2, bckgDimensions[0], bckgDimensions[1], 4)
        : ctx.fillRect(node.x - bckgDimensions[0] / 2, node.y - bckgDimensions[1] / 2, bckgDimensions[0], bckgDimensions[1]);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff'; // white text
      ctx.fillText(label, node.x, node.y);

      node.__bckgDimensions = bckgDimensions;
    })
    .nodePointerAreaPaint((node, color, ctx) => {
      ctx.fillStyle = color;
      const bckgDimensions = node.__bckgDimensions;
      bckgDimensions && ctx.fillRect(node.x - bckgDimensions[0] / 2, node.y - bckgDimensions[1] / 2, ...bckgDimensions);
    })
    .nodeVal(node => calculateNodeSize(node))
    .nodeLabel(node => `${node.name}<br/><small>${node.summary || ''}</small>`)
    .onNodeClick(handleNodeClick)
    .width(window.innerWidth)
    .height(window.innerHeight - 150)
    .backgroundColor('#0a0a0a')
    .linkColor(() => 'rgba(255,255,255,0.2)');

  window.addEventListener('resize', () => {
    graph.width(window.innerWidth).height(window.innerHeight - 150);
  });
  
  applyTimeFilter();
}

// Faded Memory Size computing
function calculateNodeSize(node) {
  const fullDataNode = db.getAllData().then(d => d.nodes.find(n => n.id === node.id));
  // In a real scenario we use synchronous memory if needed, but for simplicity:
  return 1; 
}

async function handleNodeClick(node) {
  // Update last access timestamp for Faded Memory
  await db.updateNodeAccess(node.id);
  
  if (mode === 'contrast') {
    if (selectedNodesForContrast.length < 2) {
      if(selectedNodesForContrast.find(n => n.id === node.id)) return; // Prevent double selecting same node
      selectedNodesForContrast.push(node);
      const resEl = document.getElementById('contrast-result');
      resEl.innerText = `Selected: ${selectedNodesForContrast.map(n => n.name).join(' vs ')}`;
      
      if (selectedNodesForContrast.length === 2) {
        resEl.innerText += "\nAnalyzing contrast with Gemini...";
        const data = await db.getAllData();
        const nA = data.nodes.find(x => x.id === selectedNodesForContrast[0].id);
        const nB = data.nodes.find(x => x.id === selectedNodesForContrast[1].id);
        
        const contrastText = await compareNodes(nA, nB);
        resEl.innerHTML = `<strong>Result:</strong><br/>${contrastText}`;
      }
    }
  }
}

document.getElementById('contrast-btn').addEventListener('click', () => {
  const panel = document.getElementById('contrast-panel');
  if (mode === 'normal') {
    mode = 'contrast';
    selectedNodesForContrast = [];
    panel.classList.remove('hidden');
    document.getElementById('contrast-result').innerText = "Select first node from the graph...";
  }
});

document.getElementById('close-contrast').addEventListener('click', () => {
  mode = 'normal';
  selectedNodesForContrast = [];
  document.getElementById('contrast-panel').classList.add('hidden');
});

// Time Travel Slider Hook
document.getElementById('temporal-btn').addEventListener('click', () => {
  const panel = document.getElementById('temporal-panel');
  panel.classList.toggle('hidden');
});

document.getElementById('time-slider').addEventListener('input', (e) => {
  const percent = parseInt(e.target.value, 10);
  timeTravelMax = minTimestamp + ((maxTimestamp - minTimestamp) * (percent / 100));
  
  if (percent === 100) {
    document.getElementById('time-label').innerText = "Showing All Time";
  } else {
    document.getElementById('time-label').innerText = `Viewing up to: ${new Date(timeTravelMax).toLocaleDateString()}`;
  }
  applyTimeFilter();
});

async function applyTimeFilter() {
  const data = await db.getAllData();
  const visibleNodes = data.nodes.filter(n => n.timestamp <= timeTravelMax);
  const visibleIds = new Set(visibleNodes.map(n => n.id));
  
  // Archiving/Faded Memory effect: Reduce links if they are not in visible set
  const visibleLinks = data.edges.filter(e => visibleIds.has(e.source) && visibleIds.has(e.target));
  
  const currentNodes = visibleNodes.map(n => {
    // Faded memory logic: if hasn't been accessed in 7 days, make it smaller visually or flag
    const ageSinceAccess = Date.now() - (n.lastAccessed || n.timestamp);
    const isFaded = ageSinceAccess > 7 * 24 * 3600 * 1000; 
    
    return {
      id: n.id,
      name: n.label,
      group: n.type,
      val: isFaded ? 0.5 : 1, // Visually shrink forgotten nodes
      summary: n.summary
    }
  });

  graphData.nodes = currentNodes;
  graphData.links = visibleLinks.map(e => ({ source: e.source, target: e.target, name: e.label }));
  graph.graphData({ nodes: [...currentNodes], links: [...graphData.links] });
}

// Drag and drop handling
const dropZone = document.getElementById('drop-zone');

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', async (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  let content = e.dataTransfer.getData('text/plain');
  if (!content && e.dataTransfer.files.length > 0) {
      content = "File dropped: " + e.dataTransfer.files[0].name;
  }
  if (content) {
    await processDroppedContent(content);
  }
});

// Listen to context menu additions from background script
chrome.runtime.onMessage.addListener(async (msg) => {
  if (msg.action === "dropped_content") {
    await processDroppedContent(msg.payload);
  }
});

async function processDroppedContent(content) {
  const originalText = dropZone.innerText;
  dropZone.innerText = "Extracting entities natively with Gemini...";
  try {
    // 1. Extract Entity
    const entityResult = await processEntity(content);
    if (!entityResult) {
      dropZone.innerText = "Failed to extract entity. Try again.";
      resetDropZone(originalText);
      return;
    }
    
    // 2. Get the dense vector embedding for Semantic similarity
    dropZone.innerText = "Generating semantic embeddings...";
    const embedding = await getEmbedding(`${entityResult.label} ${entityResult.summary}`);
    
    // 3. Entity Resolution (Check if we already have it to avoid duplicates)
    dropZone.innerText = "Resolving internal entities...";
    const allData = await db.getAllData();
    const resolution = await checkEntityResolution(entityResult, allData.nodes.map(n => ({id: n.id, label: n.label})));
    
    let nodeId;
    let isNewNode = false;
    
    if (resolution.isDuplicate && resolution.matchId) {
      nodeId = resolution.matchId;
      await db.updateNodeAccess(nodeId);
      dropZone.innerText = `Matched existing topic: ${entityResult.label}`;
    } else {
      isNewNode = true;
      nodeId = "node_" + Date.now();
      const newNode = {
        id: nodeId,
        label: entityResult.label,
        type: entityResult.type,
        summary: entityResult.summary,
        tags: entityResult.tags || [],
        embedding: embedding
      };
      await db.addNode(newNode);
      
      // Sync local render graph state
      graphData.nodes.push({
        id: newNode.id,
        name: newNode.label,
        group: newNode.type,
        val: 1,
        summary: newNode.summary
      });
      dropZone.innerText = `Added new topic: ${entityResult.label}`;
    }

    // 4. Connect Semantic Similarities using Vector search
    if (embedding && isNewNode && allData.nodes.length > 0) {
      const similar = await db.findSimilarNodes(embedding, 0.70, 3);
      for (const sim of similar) {
        if (sim.node.id !== nodeId) {
           await db.addEdge(nodeId, sim.node.id, "related_to");
           graphData.links.push({
             source: nodeId,
             target: sim.node.id,
             name: "related_to"
           });
        }
      }
    }

    // Reactively update the graph structure natively via the ForceGraph library
    graph.graphData({ 
        nodes: [...graphData.nodes], 
        links: [...graphData.links] 
    });

  } catch (err) {
    console.error("Pipeline breakdown:", err);
    dropZone.innerText = "Pipeline error. Check console.";
  }
  
  resetDropZone(originalText);
}

function resetDropZone(originalText) {
  setTimeout(() => {
    dropZone.innerHTML = "Drop text, links, or images here<br/>to build your graph";
  }, 3500);
}

initGraph();
