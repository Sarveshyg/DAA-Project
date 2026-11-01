# Maze Pathfinding Benchmark

An interactive web application for generating mazes and comparing **Backtracking (DFS)** against **Dijkstra's Algorithm** side-by-side.

## Overview

- **Maze Generation**: Generates customizable mazes (`15×15` up to `80×80`) with adjustable loop density (**Braid factor**) and optional high-cost **Weighted terrain**.
- **Side-by-Side Visualizer**: Watch Backtracking (DFS) and Dijkstra's Algorithm solve the exact same maze in real time, with live comparisons for execution time, nodes explored, path steps, and total path cost.
- **Empirical Analysis**: Run a multi-size benchmark suite (`10×10` to `100×100`), view scaling charts for runtime, visited nodes, and path-cost optimality gap, and export the results to CSV.

## Screenshots

### Side-by-Side Visualizer
![Side-by-side maze pathfinding visualizer](docs/screenshots/visualizer.png)

### Empirical Analysis & Benchmark Charts
![Empirical analysis benchmark charts and table](docs/screenshots/benchmark.png)

## Getting Started

```bash
npm install
npm run dev
```

Open the local URL printed in your terminal (typically `http://localhost:5173`).

## More Information

For a full walkthrough of the algorithms, architecture, and viva Q&A, see [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md).
