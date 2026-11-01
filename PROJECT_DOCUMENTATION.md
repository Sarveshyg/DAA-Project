# Maze Pathfinding Benchmark — Project Documentation & DAA Viva Guide

## 1. Project Overview & Architecture

### Objective
This application is an interactive **Design and Analysis of Algorithms (DAA)** workbench that:
1. **Generates mazes** of configurable size ($15\times 15$ to $100\times 100$) using **Iterative Recursive Backtracking (DFS)**, with optional **braiding** (loop creation) and **weighted terrain** (high-cost cells).
2. **Compares two pathfinding algorithms** side-by-side on the exact same maze from `(0, 0)` to `(rows - 1, cols - 1)`:
   - **Backtracking (DFS)** — an unweighted, depth-first heuristic search.
   - **Dijkstra's Algorithm** — a greedy, priority-queue-based shortest-path algorithm that minimizes cumulative terrain cost.
3. **Empirically benchmarks** both algorithms headlessly across increasing input sizes ($N \in \{10, 20, 40, 60, 80, 100\}$) and exports the aggregated dataset to CSV for lab reporting.

### Tech Stack (`package.json`)
- **Framework**: React `19.3.1` + TypeScript `~7.0.2` + Vite `8.4.0`
- **Styling**: Tailwind CSS (`@tailwindcss/vite`) with `IBM Plex Sans` and `JetBrains Mono` (`tabular-nums`)
- **Charts**: `chart.js` + `react-chartjs-2`
- **Icons**: `lucide-react` (used exclusively on playback/action buttons)

### Folder & File Structure
```text
DAA-Project/
├── index.html                           Entry HTML loading IBM Plex Sans & JetBrains Mono
├── package.json                         Dependencies and build/dev scripts
├── vite.config.ts                       Vite + React + Tailwind v4 plugin configuration
└── src/
    ├── index.css                        Tailwind import and base light-palette styles
    ├── main.tsx                         React root mount
    ├── App.tsx                          Main workbench layout, state, playback loop, and telemetry table
    ├── algorithms/
    │   ├── mazeGenerator.ts             Cell model, iterative DFS generator, braiding, and terrain weights
    │   └── solvers.ts                   Headless solveDFS and solveDijkstra with MinHeap and metrics
    └── components/
        ├── MazeCanvas.tsx               High-DPI HTML5 Canvas vector renderer for maze & solver states
        └── ComplexityBenchmark.tsx      Empirical analysis tab, Chart.js plots, and CSV exporter
```

### Decoupled Execution Architecture
A common pitfall in algorithm visualizers is mixing rendering (`requestAnimationFrame` / DOM updates) into the algorithm's inner loop, which corrupts timing measurements. This project strictly separates **computation** from **visualization**:

1. **Headless Execution (`solvers.ts`)**:
   - When the user clicks **Run**, `solveDFS(grid)` and `solveDijkstra(grid)` execute **completely headlessly** to completion before a single animation frame is drawn.
   - `performance.now()` brackets only the pure search logic, capturing exact `executionTimeMs`, `nodesVisited`, `pathLength`, and `totalCost`.
   - During the headless run, each cell state transition (`visiting`, `visited`, `backtracked`, `path`) is appended to a `SolverStep[]` array.
2. **Deterministic Replay (`App.tsx` + `MazeCanvas.tsx`)**:
   - `App.tsx` stores per-cell visual states in compact `Uint8Array` buffers (`dfsStatesRef` and `dijkstraStatesRef`).
   - A `requestAnimationFrame` loop advances both `SolverStep[]` arrays simultaneously according to the **Playback speed** slider, updating the `Uint8Array` buffers and redrawing both `MazeCanvas` instances.
   - When either solver finishes playback, `clearFrontierStates` converts any lingering `visiting` frontier markers to `visited`, leaving a clean final visualization of `visited`, `backtracked`, and `path` states.

---

## 2. Data Structures & Maze Generation Logic (`src/algorithms/mazeGenerator.ts`)

### Core Data Model
Each grid cell tracks its coordinates, four wall booleans, and a traversal weight (`1` for normal corridors, `5` for high-cost terrain):

```ts
export type Direction = 'top' | 'right' | 'bottom' | 'left'

export interface CellWalls {
  top: boolean
  right: boolean
  bottom: boolean
  left: boolean
}

export interface Cell {
  row: number
  col: number
  walls: CellWalls
  weight: 1 | 5
}

export interface GridCoord {
  row: number
  col: number
}

export interface GenerationStep {
  type: 'visit' | 'carve' | 'backtrack' | 'braid'
  current: GridCoord
  next?: GridCoord
  direction?: Direction
}

export interface MazeGenerationOptions {
  rows: number
  cols: number
  braidFactor?: number
  weighted?: boolean
  start?: GridCoord
}

export interface MazeGenerationResult {
  grid: Cell[][]
  steps: GenerationStep[]
}

export function generateMaze(options: MazeGenerationOptions): MazeGenerationResult
```

### Iterative Recursive Backtracking (DFS)
1. **Initialization**: Create a `rows × cols` grid where all 4 walls (`top`, `right`, `bottom`, `left`) are `true` and `weight` is `1`. Maintain a `visited: boolean[][]` matrix and an explicit `stack: GridCoord[]`.
2. **Start**: Mark `(startRow, startCol)` visited, push it onto `stack`, and record a `'visit'` step.
3. **Carving Loop**: While `stack.length > 0`:
   - Peek `current = stack[stack.length - 1]`.
   - Collect all in-bounds unvisited neighbors.
   - **If unvisited neighbors exist**: Pick one at random, knock down the shared wall on both `current` and `neighbor`, mark `neighbor` visited, push `neighbor` onto `stack`, and record a `'carve'` step.
   - **Else**: Pop `current` from `stack` and record a `'backtrack'` step.

#### Why an Explicit Stack Instead of Call-Stack Recursion?
In a worst-case DFS carving order on an $80 \times 80$ ($6,400$ cells) or $100 \times 100$ ($10,000$ cells) grid, a single winding corridor can reach a depth of $O(N^2)$ frames. JavaScript engines typically cap the call stack around ~10,000 frames, so recursive DFS risks throwing `RangeError: Maximum call stack size exceeded`. Using a heap-allocated `GridCoord[]` array as an explicit stack eliminates call-stack overflow regardless of grid size.

### Why Braiding (`braidFactor`) and Weighted Terrain (`weight = 5`) Matter
- **Perfect Maze Limitation**: Standard DFS maze generation produces a **spanning tree** of the grid graph—every pair of cells has **exactly one** simple path between them. On a spanning tree, every complete solver (DFS, BFS, Dijkstra) must ultimately traverse the exact same unique path from `(0, 0)` to `(rows - 1, cols - 1)`, making path-cost comparison trivial.
- **Braiding (`braidFactor` $\in [0, 0.3]$, default `0.25`)**: After DFS finishes, `applyBraid` finds all dead-end cells (cells with `countWalls(cell) === 3`), shuffles them, and with probability `braidFactor` removes one closed wall—preferring an adjacent dead-end neighbor when available. This introduces cycles (loops) and multiple competing routes from start to target.
- **Weighted Terrain (`weighted: true`)**: `applyWeights` uses a partial Fisher-Yates shuffle to assign `weight = 5` to `Math.round(rows * cols * 0.25)` (25%) randomly chosen cells. Together with braiding, this creates scenarios where a physically longer path through `weight = 1` corridors is cheaper than a shorter path crossing `weight = 5` cells—allowing Dijkstra's cost-optimality to shine over Backtracking DFS.

---

## 3. Pathfinding Algorithms: Step-by-Step Logic (`src/algorithms/solvers.ts`)

### Shared Output Contract
```ts
export type SolverCellState = 'visiting' | 'visited' | 'backtracked' | 'path'

export interface SolverStep {
  row: number
  col: number
  state: SolverCellState
}

export interface SolverMetrics {
  executionTimeMs: number
  nodesVisited: number
  pathLength: number
  totalCost: number
}

export interface SolverResult {
  found: boolean
  path: GridCoord[]
  steps: SolverStep[]
  metrics: SolverMetrics
}
```

### Backtracking Solver (`solveDFS`)
```ts
export function solveDFS(grid: Cell[][]): SolverResult
```
1. **Explicit Frame Stack**: Each stack entry stores `{ row, col, nextDirIndex }` so the solver remembers which of the 4 directions (`right`, `bottom`, `left`, `top`) it has already tried for that cell.
2. **Fixed Exploration Order**: At the top frame, it checks `DIRECTIONS[frame.nextDirIndex]` (`right` $\to$ `bottom` $\to$ `left` $\to$ `top`). If there is no wall and the neighbor is unvisited, it marks the current cell `visited`, marks the neighbor `visited` in `visited[][]`, pushes `{ row: nr, col: nc, nextDirIndex: 0 }`, and emits `visiting`.
3. **Dead-End Backtracking**: When `frame.nextDirIndex >= 4` (all open passages from this cell lead to already-visited dead ends), it pops the frame, emits `backtracked`, and resumes the parent frame.
4. **Early Termination**: As soon as `frame.row === rows - 1 && frame.col === cols - 1`, it stops immediately. The remaining `stack` directly forms the solution `path`.
5. **Properties**:
   - **Complete on finite graphs**: Guaranteed to find a path if one exists.
   - **Not optimal**: Ignores both step count and cell weights; it commits to the first valid path found by its fixed direction order.

### Dijkstra's Algorithm Solver (`solveDijkstra`)
```ts
export function solveDijkstra(grid: Cell[][]): SolverResult
```
1. **Custom Binary Min-Heap (`MinHeap`)**: Stores `{ row, col, cost }` ordered by `cost` using `bubbleUp` on `push` and `sinkDown` on `pop` in $O(\log V)$ time.
2. **Lazy Deletion**: Instead of implementing an $O(\log V)$ decrease-key index map, `solveDijkstra` pushes a new heap entry whenever a strictly cheaper path is found and skips stale entries on `pop` using `if (settled[current.row][current.col]) continue`.
3. **Edge Relaxation**:
   - Initialize `dist[0][0] = 0` and all other `dist[r][c] = Infinity`.
   - For each open neighbor `(nr, nc)` of the settled cell `current`, compute `newCost = current.cost + grid[nr][nc].weight`.
   - If `newCost < dist[nr][nc]`, update `dist[nr][nc] = newCost`, set `parent[nr][nc] = { row: current.row, col: current.col }`, push `{ row: nr, col: nc, cost: newCost }`, and emit `visiting`.
4. **Termination & Path Reconstruction**: Stops when `(rows - 1, cols - 1)` is popped and settled. Walks `parent` pointers backward from `(rows - 1, cols - 1)` to `(0, 0)` and reverses to produce `path`.
5. **Properties**:
   - **Cost-Optimal**: Since all cell weights are positive ($1$ or $5$), the greedy settlement order guarantees `dist[targetRow][targetCol]` is the minimum possible path cost.

---

## 4. Theoretical vs. Empirical Complexity Analysis

Let $V = N^2$ be the number of grid cells (vertices) and $E$ be the number of open passages (edges). On a 2D grid graph, each vertex has degree at most $4$, so $E \le 2N(N - 1) = O(V)$ (specifically $E = V - 1$ for a perfect maze, and $V - 1 \le E \le 2V$ with braiding).

| Module / Algorithm | Time Complexity | Space Complexity | Optimal? | Complete? | Primary Data Structure |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Maze Generation (DFS)** | $O(V + E) = O(N^2)$ | $O(V) = O(N^2)$ | N/A | Yes | Explicit `GridCoord[]` stack + `visited[][]` |
| **Backtracking Solver (`solveDFS`)** | $O(V + E) = O(N^2)$ | $O(V) = O(N^2)$ | No | Yes | Explicit `DFSFrame[]` stack + `visited[][]` |
| **Dijkstra's Solver (`solveDijkstra`)** | $O((V + E) \log V) = O(N^2 \log N^2)$ | $O(V) = O(N^2)$ | Yes (Min-Cost) | Yes | Binary `MinHeap` + `dist[][]` + `parent[][]` |

### How the Empirical Analysis Tab Works (`src/components/ComplexityBenchmark.tsx`)
1. Clicking **Run benchmark suite** runs a headless loop across $N \in \{10, 20, 40, 60, 80, 100\}$ ($V \in \{100, 400, 1600, 3600, 6400, 10000\}$).
2. For each $N$, it generates **5 random mazes** using the active **Braid factor** and **Weighted terrain** settings, runs both `solveDFS` and `solveDijkstra` without any canvas rendering, and averages:
   - Execution time (`ms`)
   - Nodes visited
   - Total path cost and **Cost Optimality Gap** (`DFS Avg Cost - Dijkstra Avg Cost`)
3. Renders two interactive **Chart.js** line charts (`Input size vs. Average execution time` and `Input size vs. Nodes visited & Path cost gap`) plus an aggregated table.
4. Clicking **Export CSV** downloads `daa_benchmark_braid<X>_<weighted|unweighted>.csv` for direct inclusion in your DAA lab report.

---

## 5. Teammate Walkthrough & Viva / Review Q&A Cheat Sheet

### 2-Minute Live Demo Script
1. **Setup (15s)**: Point out the clean split-pane workbench. Confirm the default settings in the left inspector: **Grid dimensions** `30×30`, **Braid factor** `25%`, **Weighted terrain** `On`.
2. **Run Visual Race (45s)**: Click **Run** in the top bar. Point out how **Backtracking (DFS)** dives straight down/right and hits dead ends (rose cells) before backtracking, while **Dijkstra's Algorithm** expands a balanced frontier (blue) that routes around amber `5`-weight cells.
3. **Compare Telemetry (30s)**: Point to the bottom telemetry table once both complete:
   - Show that Dijkstra's **Total path cost** is noticeably lower than DFS's (negative **Delta** in cobalt blue), even if Dijkstra explored more nodes.
   - Mention that **Execution time (ms)** is measured headlessly via `performance.now()` before playback.
4. **Empirical Benchmark (30s)**: Switch to the **Empirical analysis** tab, click **Run benchmark suite**, and show the two Chart.js scaling curves ($O(V + E)$ vs. $O((V + E) \log V)$) and the **Export CSV** button.

### DAA Viva & Review Q&A Cheat Sheet

**Q1: Why does Dijkstra explore more nodes than DFS yet still win on path cost?**  
**A:** DFS commits to a single depth-first branch and stops as soon as it touches `(rows - 1, cols - 1)`, so it often leaves large parts of the maze unexplored—but the path it finds may be long or cross many `weight = 5` cells. Dijkstra expands in non-decreasing order of cumulative cost, so it must settle all cheaper regions before settling the target; that guarantees minimum total cost at the expense of exploring more vertices.

**Q2: How would Dijkstra behave if all cell weights were equal to 1 (unweighted maze)?**  
**A:** When every edge/cell has unit weight $1$, Dijkstra's priority queue orders nodes strictly by hop distance from `(0, 0)`, which is behaviorally identical to **Breadth-First Search (BFS)**. In that case, Dijkstra guarantees the minimum number of steps (`Path steps`), though a standard FIFO queue in BFS would achieve $O(V + E)$ instead of $O((V + E) \log V)$.

**Q3: Why is braiding (`braidFactor`) necessary if we already have weighted terrain?**  
**A:** Without braiding, a DFS-generated maze is a spanning tree with only **one** unique simple path between `(0, 0)` and `(rows - 1, cols - 1)`. If there is only one path, neither algorithm has a choice—both must return the exact same path and cost. Braiding removes dead-end walls to create cycles, giving Dijkstra alternative cheaper routes around `weight = 5` cells.

**Q4: Why did you use an explicit stack instead of recursion for maze generation and DFS?**  
**A:** On an $80 \times 80$ or $100 \times 100$ grid, a single DFS path can be up to $10,000$ cells deep, which can exceed the JavaScript engine's call-stack limit and crash with a stack overflow. An explicit heap-allocated array stack avoids call-stack limits completely.

**Q5: What is the worst-case time complexity of your binary heap operations in `MinHeap`?**  
**A:** Both `push` (`bubbleUp`) and `pop` (`sinkDown`) run in $O(\log H)$ time, where $H$ is the current heap size. With lazy deletion, at most one entry is pushed per edge relaxation, so $H \le E = O(V)$ and every heap operation is $O(\log V)$.

**Q6: Why use lazy deletion in `MinHeap` instead of `decreaseKey`?**  
**A:** Implementing `decreaseKey` requires maintaining an auxiliary position map from `(row, col)` to heap index and updating it on every swap. Because grid graphs are sparse ($E \le 2V$), lazy deletion (pushing a new entry and ignoring already-settled cells via `settled[r][c]`) keeps the asymptotic complexity $O((V + E) \log V)$ while keeping the code simpler and faster in practice.

**Q7: Why use HTML5 Canvas instead of rendering $100 \times 100$ DOM `<div>` elements?**  
**A:** A $100 \times 100$ grid has $10,000$ cells. Updating $10,000$ DOM nodes per animation frame triggers heavy browser layout/style recalculation and jank. A single HTML5 `<canvas>` draws all cells and walls in one immediate-mode pass in a few milliseconds at 60 fps.

**Q8: How do you ensure `Execution time (ms)` is not distorted by animation speed?**  
**A:** Both `solveDFS` and `solveDijkstra` run headlessly to completion inside `performance.now()` brackets before any canvas rendering begins. The **Playback speed** slider only controls how many pre-recorded `SolverStep[]` snapshots are painted per `requestAnimationFrame` tick.

**Q9: Is Backtracking (DFS) guaranteed to find a path in any generated maze?**  
**A:** Yes. Because the graph is finite, `visited[][]` prevents revisiting cells (avoiding infinite loops in braided cycles), and the maze generator builds a connected spanning tree before adding braid edges, DFS is **complete** and will always reach `(rows - 1, cols - 1)`.

**Q10: Why can't Dijkstra's Algorithm be used if the maze had negative cell weights?**  
**A:** Dijkstra's greedy invariant assumes that once a vertex `u` is popped from the min-heap with minimum cost `dist[u]`, no future path through remaining unsettled vertices can ever reduce `dist[u]`. Negative weights break that invariant, requiring Bellman-Ford ($O(VE)$) instead.
