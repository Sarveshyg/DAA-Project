import type { Direction, GridCoord } from './mazeGenerator'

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

export interface NeighborOffset {
  dr: number
  dc: number
  dir: Direction
}

export const DIRECTIONS: readonly NeighborOffset[] = [
  { dr: 0, dc: 1, dir: 'right' },
  { dr: 1, dc: 0, dir: 'bottom' },
  { dr: 0, dc: -1, dir: 'left' },
  { dr: -1, dc: 0, dir: 'top' },
]
