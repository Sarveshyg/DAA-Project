import { useEffect, useRef } from 'react'
import type { Cell, GridCoord } from '../algorithms/mazeGenerator'

export const CELL_STATE_UNVISITED = 0
export const CELL_STATE_VISITING = 1
export const CELL_STATE_VISITED = 2
export const CELL_STATE_BACKTRACKED = 3
export const CELL_STATE_PATH = 4

interface MazeCanvasProps {
  grid: Cell[][]
  cellStates: Uint8Array
  path: GridCoord[]
  showPathLine: boolean
  activeGenHead: GridCoord | null
  renderTick: number
}

const CANVAS_LOGICAL_SIZE = 540

export function MazeCanvas({
  grid,
  cellStates,
  path,
  showPathLine,
  activeGenHead,
  renderTick,
}: MazeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return
    }

    const rows = grid.length
    const cols = rows > 0 ? grid[0].length : 0
    if (rows === 0 || cols === 0) {
      return
    }

    const dpr = window.devicePixelRatio || 1
    const targetWidth = Math.floor(CANVAS_LOGICAL_SIZE * dpr)
    const targetHeight = Math.floor(CANVAS_LOGICAL_SIZE * dpr)

    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth
      canvas.height = targetHeight
    }

    ctx.save()
    ctx.scale(dpr, dpr)

    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, CANVAS_LOGICAL_SIZE, CANVAS_LOGICAL_SIZE)

    const cellW = CANVAS_LOGICAL_SIZE / cols
    const cellH = CANVAS_LOGICAL_SIZE / rows

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = grid[r][c]
        const state = cellStates[r * cols + c]
        const x = c * cellW
        const y = r * cellH

        if (state === CELL_STATE_VISITING) {
          ctx.fillStyle = '#93C5FD'
          ctx.fillRect(x, y, cellW, cellH)
        } else if (state === CELL_STATE_VISITED) {
          ctx.fillStyle = '#E2E8F0'
          ctx.fillRect(x, y, cellW, cellH)
        } else if (state === CELL_STATE_BACKTRACKED) {
          ctx.fillStyle = '#FFE4E6'
          ctx.fillRect(x, y, cellW, cellH)
        } else if (state === CELL_STATE_PATH) {
          ctx.fillStyle = '#DBEAFE'
          ctx.fillRect(x, y, cellW, cellH)
        }

        if (cell.weight === 5) {
          ctx.fillStyle = state === CELL_STATE_UNVISITED ? '#FEF3C7' : 'rgba(254, 243, 199, 0.65)'
          ctx.fillRect(x, y, cellW, cellH)

          if (cellW >= 14) {
            ctx.fillStyle = '#B45309'
            ctx.font = `500 ${Math.max(8, Math.floor(cellW * 0.36))}px "JetBrains Mono", monospace`
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText('5', x + cellW * 0.5, y + cellH * 0.52)
          } else {
            ctx.strokeStyle = '#F59E0B'
            ctx.lineWidth = 0.75
            ctx.beginPath()
            ctx.moveTo(x + 1, y + cellH - 1)
            ctx.lineTo(x + cellW - 1, y + 1)
            ctx.stroke()
          }
        }
      }
    }

    if (activeGenHead) {
      ctx.fillStyle = '#2563EB'
      ctx.fillRect(
        activeGenHead.col * cellW,
        activeGenHead.row * cellH,
        cellW,
        cellH,
      )
    }

    const markerPad = Math.max(1.5, cellW * 0.22)
    ctx.fillStyle = '#059669'
    ctx.fillRect(
      markerPad,
      markerPad,
      Math.max(2, cellW - markerPad * 2),
      Math.max(2, cellH - markerPad * 2),
    )

    ctx.fillStyle = '#E11D48'
    ctx.fillRect(
      (cols - 1) * cellW + markerPad,
      (rows - 1) * cellH + markerPad,
      Math.max(2, cellW - markerPad * 2),
      Math.max(2, cellH - markerPad * 2),
    )

    if (showPathLine && path.length > 1) {
      ctx.beginPath()
      ctx.strokeStyle = '#2563EB'
      ctx.lineWidth = Math.max(1.75, Math.min(cellW, cellH) * 0.32)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.moveTo((path[0].col + 0.5) * cellW, (path[0].row + 0.5) * cellH)
      for (let i = 1; i < path.length; i++) {
        ctx.lineTo((path[i].col + 0.5) * cellW, (path[i].row + 0.5) * cellH)
      }
      ctx.stroke()
    }

    ctx.strokeStyle = '#18181B'
    ctx.lineWidth = Math.max(0.85, Math.min(cellW, cellH) * 0.1)
    ctx.beginPath()

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const walls = grid[r][c].walls
        const x1 = c * cellW
        const y1 = r * cellH
        const x2 = x1 + cellW
        const y2 = y1 + cellH

        if (walls.top) {
          ctx.moveTo(x1, y1)
          ctx.lineTo(x2, y1)
        }
        if (walls.right) {
          ctx.moveTo(x2, y1)
          ctx.lineTo(x2, y2)
        }
        if (walls.bottom) {
          ctx.moveTo(x1, y2)
          ctx.lineTo(x2, y2)
        }
        if (walls.left) {
          ctx.moveTo(x1, y1)
          ctx.lineTo(x1, y2)
        }
      }
    }

    ctx.stroke()
    ctx.restore()
  }, [grid, cellStates, path, showPathLine, activeGenHead, renderTick])

  return (
    <canvas
      ref={canvasRef}
      className="h-full max-h-full w-auto max-w-full aspect-square border border-[#E4E4E7] bg-white"
    />
  )
}
