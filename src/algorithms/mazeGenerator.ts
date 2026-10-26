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

export function createEmptyGrid(rows: number, cols: number): Cell[][] {
  const grid: Cell[][] = new Array(rows)
  for (let r = 0; r < rows; r++) {
    const row: Cell[] = new Array(cols)
    for (let c = 0; c < cols; c++) {
      row[c] = {
        row: r,
        col: c,
        walls: {
          top: true,
          right: true,
          bottom: true,
          left: true,
        },
        weight: 1,
      }
    }
    grid[r] = row
  }
  return grid
}
