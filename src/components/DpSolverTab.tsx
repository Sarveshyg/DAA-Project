import { useCallback, useEffect, useRef, useState } from 'react'
import { Play, RotateCcw, Shuffle } from 'lucide-react'
import { generateMaze, type Cell } from '../algorithms/mazeGenerator'
import { solveMazeDP, type DpSolverResult, type DpStep } from '../algorithms/dpSolver'
import {
  CELL_STATE_PATH,
  CELL_STATE_VISITED,
  CELL_STATE_VISITING,
  MazeCanvas,
} from './MazeCanvas'

type GridSizeOption = 15 | 30 | 50 | 80

const GRID_SIZES: readonly GridSizeOption[] = [15, 30, 50, 80]

interface DpSolverTabProps {
  sharedGrid: Cell[][]
}

export function DpSolverTab({ sharedGrid }: DpSolverTabProps) {
  const [gridSize, setGridSize] = useState<GridSizeOption>(30)
  const [braidPercent, setBraidPercent] = useState<number>(25)
  const [weighted, setWeighted] = useState<boolean>(true)
  const [speed, setSpeed] = useState<number>(65)
  const [grid, setGrid] = useState<Cell[][]>(() =>
    generateMaze({ rows: 30, cols: 30, braidFactor: 0.25, weighted: true }).grid,
  )
  const [result, setResult] = useState<DpSolverResult | null>(null)
  const [isDone, setIsDone] = useState<boolean>(false)
  const [renderTick, setRenderTick] = useState<number>(0)

  const statesRef = useRef<Uint8Array>(new Uint8Array(30 * 30))
  const stepIndexRef = useRef<number>(0)
  const resultRef = useRef<DpSolverResult | null>(null)
  const rafIdRef = useRef<number | null>(null)
  const accumulatorRef = useRef<number>(0)
  const speedRef = useRef<number>(speed)

  useEffect(() => {
    speedRef.current = speed
  }, [speed])

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      stopLoop()
    }
  }, [stopLoop])

  const resetPlayback = useCallback((rows: number, cols: number) => {
    stopLoop()
    statesRef.current = new Uint8Array(rows * cols)
    stepIndexRef.current = 0
    resultRef.current = null
    setResult(null)
    setIsDone(false)
    setRenderTick((t) => t + 1)
  }, [stopLoop])

  const handleGenerate = useCallback(
    (size: GridSizeOption = gridSize, braid: number = braidPercent, isWeighted: boolean = weighted) => {
      const generated = generateMaze({
        rows: size,
        cols: size,
        braidFactor: braid / 100,
        weighted: isWeighted,
      }).grid
      setGrid(generated)
      resetPlayback(size, size)
    },
    [braidPercent, gridSize, resetPlayback, weighted],
  )

  const handleUseSharedMaze = () => {
    const rows = sharedGrid.length
    const cols = rows > 0 ? sharedGrid[0].length : 0
    if (rows === 0 || cols === 0) {
      return
    }
    setGrid(sharedGrid)
    resetPlayback(rows, cols)
  }

  const handleRun = () => {
    const rows = grid.length
    const cols = rows > 0 ? grid[0].length : 0
    if (rows === 0 || cols === 0) {
      return
    }

    resetPlayback(rows, cols)
    const dpResult = solveMazeDP(grid, { row: 0, col: 0 }, { row: rows - 1, col: cols - 1 })
    resultRef.current = dpResult
    setResult(dpResult)

    const stepFrame = () => {
      const res = resultRef.current
      if (!res) {
        rafIdRef.current = null
        return
      }

      const currentSpeed = speedRef.current
      const cellScale = Math.max(1, (rows * cols) / 900)
      const rate =
        currentSpeed <= 15
          ? (currentSpeed / 15) * 0.8 + 0.15
          : Math.pow(currentSpeed / 14, 2.05) * cellScale

      accumulatorRef.current += rate
      const stepsToRun = Math.floor(accumulatorRef.current)
      accumulatorRef.current -= stepsToRun

      if (stepsToRun > 0) {
        const limit = Math.min(res.steps.length, stepIndexRef.current + stepsToRun)
        for (let i = stepIndexRef.current; i < limit; i++) {
          const step: DpStep = res.steps[i]
          const idx = step.row * cols + step.col
          if (step.state === 'path') {
            statesRef.current[idx] = CELL_STATE_PATH
          } else if (step.state === 'visiting') {
            statesRef.current[idx] = CELL_STATE_VISITING
          } else {
            statesRef.current[idx] = CELL_STATE_VISITED
          }
        }
        stepIndexRef.current = limit
        setRenderTick((t) => t + 1)
      }

      if (stepIndexRef.current >= res.steps.length) {
        setIsDone(true)
        rafIdRef.current = null
        return
      }

      rafIdRef.current = requestAnimationFrame(stepFrame)
    }

    accumulatorRef.current = 0
    rafIdRef.current = requestAnimationFrame(stepFrame)
  }

  const handleReset = () => {
    const rows = grid.length
    const cols = rows > 0 ? grid[0].length : 0
    resetPlayback(rows, cols)
  }

  const rows = grid.length
  const cols = rows > 0 ? grid[0].length : 0

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <aside className="flex w-full shrink-0 flex-col gap-4 border-b border-[#E4E4E7] bg-white p-4 lg:w-[280px] lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div className="border-b border-[#E4E4E7] pb-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-[#18181B]">Grid dimensions</span>
            <span className="font-mono text-xs tabular-nums text-[#71717A]">
              {rows}×{cols} ({(rows * cols).toLocaleString()})
            </span>
          </div>
          <div className="grid grid-cols-4 overflow-hidden rounded border border-[#E4E4E7] bg-[#FAFAFA]">
            {GRID_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => {
                  setGridSize(size)
                  handleGenerate(size, braidPercent, weighted)
                }}
                className={`border-r border-[#E4E4E7] py-1.5 font-mono text-xs font-medium tabular-nums last:border-r-0 transition ${
                  gridSize === size
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#71717A] hover:bg-white hover:text-[#18181B]'
                }`}
              >
                {size}×{size}
              </button>
            ))}
          </div>
        </div>

        <div className="border-b border-[#E4E4E7] pb-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-[#18181B]">Braid factor</span>
            <span className="font-mono text-xs font-medium tabular-nums text-[#2563EB]">
              {braidPercent}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={30}
            step={1}
            value={braidPercent}
            onChange={(e) => {
              const next = Number(e.target.value)
              setBraidPercent(next)
              handleGenerate(gridSize, next, weighted)
            }}
            className="h-1.5 w-full cursor-pointer accent-[#2563EB]"
          />
        </div>

        <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-4">
          <div>
            <div className="text-xs font-medium text-[#18181B]">Weighted terrain</div>
            <div className="mt-0.5 text-[11px] text-[#71717A]">
              25% cells with cost <span className="font-mono tabular-nums">5</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !weighted
              setWeighted(next)
              handleGenerate(gridSize, braidPercent, next)
            }}
            className={`h-7 w-14 rounded border text-xs font-medium transition ${
              weighted
                ? 'border-[#2563EB] bg-[#2563EB] text-white'
                : 'border-[#E4E4E7] bg-[#FAFAFA] text-[#71717A] hover:text-[#18181B]'
            }`}
          >
            {weighted ? 'On' : 'Off'}
          </button>
        </div>

        <div className="border-b border-[#E4E4E7] pb-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-[#18181B]">Playback speed</span>
            <span className="font-mono text-xs font-medium tabular-nums text-[#2563EB]">
              {speed}%
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={100}
            step={1}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer accent-[#2563EB]"
          />
        </div>

        <div className="flex flex-col gap-2 border-b border-[#E4E4E7] pb-4">
          <button
            type="button"
            onClick={handleRun}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-[#2563EB] bg-[#2563EB] px-3 text-xs font-medium text-white transition hover:bg-[#1D4ED8]"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Run DP solver
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleGenerate()}
              className="inline-flex h-7 items-center justify-center gap-1.5 rounded border border-[#E4E4E7] bg-white px-2 text-xs font-medium text-[#18181B] transition hover:border-[#2563EB]"
            >
              <Shuffle className="h-3.5 w-3.5 text-[#71717A]" />
              New maze
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-7 items-center justify-center gap-1.5 rounded border border-[#E4E4E7] bg-white px-2 text-xs font-medium text-[#71717A] transition hover:text-[#18181B]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>

          <button
            type="button"
            onClick={handleUseSharedMaze}
            className="h-7 rounded border border-[#E4E4E7] bg-[#FAFAFA] px-2 text-xs font-medium text-[#71717A] transition hover:border-[#2563EB] hover:text-[#18181B]"
          >
            Reuse active visualizer maze
          </button>
        </div>

        <div>
          <div className="mb-1.5 text-xs font-medium text-[#18181B]">DP recurrence</div>
          <div className="rounded border border-[#E4E4E7] bg-[#FAFAFA] p-2.5 font-mono text-[11px] leading-relaxed text-[#18181B]">
            dp[k][r][c] = min(dp[k-1][r][c], dp[k-1][u] + weight[r][c])
          </div>
        </div>
      </aside>

      <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#FAFAFA]">
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#E4E4E7] bg-white px-4">
          <span className="text-xs font-semibold text-[#18181B]">
            Dynamic Programming (Bellman-Ford over step count k)
          </span>
          <span className="font-mono text-[11px] tabular-nums text-[#71717A]">
            Θ(V²) time · Θ(V) space
          </span>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center p-4">
          <MazeCanvas
            grid={grid}
            cellStates={statesRef.current}
            path={result?.path ?? []}
            showPathLine={isDone}
            activeGenHead={null}
            renderTick={renderTick}
          />
        </div>

        <footer className="shrink-0 border-t border-[#E4E4E7] bg-white px-4 py-2.5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <div>
              <div className="text-[11px] text-[#71717A]">Path cost</div>
              <div className="font-mono text-xs font-semibold tabular-nums text-[#2563EB]">
                {result ? result.totalCost.toLocaleString() : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#71717A]">Path length</div>
              <div className="font-mono text-xs font-semibold tabular-nums text-[#18181B]">
                {result ? Math.max(0, result.path.length - 1).toLocaleString() : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#71717A]">Relaxation passes (k)</div>
              <div className="font-mono text-xs font-semibold tabular-nums text-[#18181B]">
                {result ? result.passes.toLocaleString() : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#71717A]">Nodes evaluated</div>
              <div className="font-mono text-xs font-semibold tabular-nums text-[#18181B]">
                {result ? result.nodesEvaluated.toLocaleString() : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#71717A]">Execution time</div>
              <div className="font-mono text-xs font-semibold tabular-nums text-[#18181B]">
                {result ? `${result.executionTimeMs.toFixed(3)} ms` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#71717A]">Time complexity</div>
              <div className="font-mono text-xs font-semibold tabular-nums text-[#71717A]">
                Θ(V²)
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#71717A]">Space complexity</div>
              <div className="font-mono text-xs font-semibold tabular-nums text-[#71717A]">
                Θ(V)
              </div>
            </div>
          </div>
        </footer>
      </main>
    </div>
  )
}
