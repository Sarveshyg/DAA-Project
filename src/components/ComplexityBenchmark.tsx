import { useState } from 'react'
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Title,
  Tooltip,
  type ChartOptions,
} from 'chart.js'
import { Line } from 'react-chartjs-2'
import { Download, Play } from 'lucide-react'
import { generateMaze } from '../algorithms/mazeGenerator'
import { solveDFS, solveDijkstra } from '../algorithms/solvers'

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
)

const BENCHMARK_SIZES = [10, 20, 40, 60, 80, 100] as const
const TRIALS_PER_SIZE = 5

export interface BenchmarkRow {
  gridSize: number
  vertices: number
  dfsAvgTimeMs: number
  dijkstraAvgTimeMs: number
  dfsAvgVisited: number
  dijkstraAvgVisited: number
  dfsAvgCost: number
  dijkstraAvgCost: number
  avgCostGap: number
}

interface ComplexityBenchmarkProps {
  braidPercent: number
  weighted: boolean
}

export function ComplexityBenchmark({
  braidPercent,
  weighted,
}: ComplexityBenchmarkProps) {
  const [results, setResults] = useState<BenchmarkRow[]>([])
  const [isRunning, setIsRunning] = useState<boolean>(false)

  const handleRunSuite = () => {
    setIsRunning(true)
    setTimeout(() => {
      const rows: BenchmarkRow[] = []
      const braidFactor = braidPercent / 100

      for (const n of BENCHMARK_SIZES) {
        let dfsTimeSum = 0
        let dijTimeSum = 0
        let dfsVisitedSum = 0
        let dijVisitedSum = 0
        let dfsCostSum = 0
        let dijCostSum = 0

        for (let trial = 0; trial < TRIALS_PER_SIZE; trial++) {
          const { grid } = generateMaze({
            rows: n,
            cols: n,
            braidFactor,
            weighted,
          })
          const dfs = solveDFS(grid)
          const dij = solveDijkstra(grid)

          dfsTimeSum += dfs.metrics.executionTimeMs
          dijTimeSum += dij.metrics.executionTimeMs
          dfsVisitedSum += dfs.metrics.nodesVisited
          dijVisitedSum += dij.metrics.nodesVisited
          dfsCostSum += dfs.metrics.totalCost
          dijCostSum += dij.metrics.totalCost
        }

        const dfsAvgCost = dfsCostSum / TRIALS_PER_SIZE
        const dijkstraAvgCost = dijCostSum / TRIALS_PER_SIZE

        rows.push({
          gridSize: n,
          vertices: n * n,
          dfsAvgTimeMs: dfsTimeSum / TRIALS_PER_SIZE,
          dijkstraAvgTimeMs: dijTimeSum / TRIALS_PER_SIZE,
          dfsAvgVisited: dfsVisitedSum / TRIALS_PER_SIZE,
          dijkstraAvgVisited: dijVisitedSum / TRIALS_PER_SIZE,
          dfsAvgCost,
          dijkstraAvgCost,
          avgCostGap: Math.max(0, dfsAvgCost - dijkstraAvgCost),
        })
      }

      setResults(rows)
      setIsRunning(false)
    }, 16)
  }

  const handleExportCSV = () => {
    if (results.length === 0) {
      return
    }
    const headers = [
      'GridSize',
      'Vertices_N2',
      'DFS_Avg_Time_ms',
      'Dijkstra_Avg_Time_ms',
      'DFS_Avg_Nodes_Visited',
      'Dijkstra_Avg_Nodes_Visited',
      'DFS_Avg_Cost',
      'Dijkstra_Avg_Cost',
      'Avg_Path_Cost_Optimality_Gap',
    ]
    const lines = [
      headers.join(','),
      ...results.map((r) =>
        [
          `${r.gridSize}x${r.gridSize}`,
          r.vertices,
          r.dfsAvgTimeMs.toFixed(4),
          r.dijkstraAvgTimeMs.toFixed(4),
          r.dfsAvgVisited.toFixed(2),
          r.dijkstraAvgVisited.toFixed(2),
          r.dfsAvgCost.toFixed(2),
          r.dijkstraAvgCost.toFixed(2),
          r.avgCostGap.toFixed(2),
        ].join(','),
      ),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `daa_benchmark_braid${braidPercent}_${weighted ? 'weighted' : 'unweighted'}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const labels = results.map((r) => `${r.vertices.toLocaleString()} (${r.gridSize}×${r.gridSize})`)

  const timeChartData = {
    labels,
    datasets: [
      {
        label: 'Backtracking (DFS) avg time (ms)',
        data: results.map((r) => Number(r.dfsAvgTimeMs.toFixed(4))),
        borderColor: '#64748B',
        backgroundColor: 'rgba(100, 116, 139, 0.08)',
        tension: 0.2,
        fill: true,
        pointRadius: 3.5,
      },
      {
        label: "Dijkstra's avg time (ms)",
        data: results.map((r) => Number(r.dijkstraAvgTimeMs.toFixed(4))),
        borderColor: '#2563EB',
        backgroundColor: 'rgba(37, 99, 235, 0.08)',
        tension: 0.2,
        fill: true,
        pointRadius: 3.5,
      },
    ],
  }

  const timeChartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        labels: {
          color: '#18181B',
          font: { family: 'IBM Plex Sans', size: 12 },
        },
      },
      title: {
        display: true,
        text: 'Input size (N² vertices) vs. Average execution time (ms)',
        color: '#18181B',
        font: { family: 'IBM Plex Sans', size: 13, weight: 600 },
      },
    },
    scales: {
      x: {
        ticks: { color: '#71717A', font: { family: 'JetBrains Mono', size: 11 } },
        grid: { color: '#F4F4F5' },
      },
      y: {
        beginAtZero: true,
        title: {
          display: true,
          text: 'Execution time (ms)',
          color: '#71717A',
          font: { family: 'IBM Plex Sans', size: 11 },
        },
        ticks: { color: '#71717A', font: { family: 'JetBrains Mono', size: 11 } },
        grid: { color: '#F4F4F5' },
      },
    },
  }

  const visitedGapChartData = {
    labels,
    datasets: [
      {
        label: 'DFS avg nodes visited',
        data: results.map((r) => Number(r.dfsAvgVisited.toFixed(1))),
        borderColor: '#64748B',
        backgroundColor: 'rgba(100, 116, 139, 0.08)',
        tension: 0.2,
        yAxisID: 'y',
        pointRadius: 3.5,
      },
      {
        label: 'Dijkstra avg nodes visited',
        data: results.map((r) => Number(r.dijkstraAvgVisited.toFixed(1))),
        borderColor: '#2563EB',
        backgroundColor: 'rgba(37, 99, 235, 0.08)',
        tension: 0.2,
        yAxisID: 'y',
        pointRadius: 3.5,
      },
      {
        label: 'Avg path cost optimality gap',
        data: results.map((r) => Number(r.avgCostGap.toFixed(1))),
        borderColor: '#D97706',
        backgroundColor: 'rgba(217, 119, 6, 0.1)',
        borderDash: [5, 4],
        tension: 0.2,
        yAxisID: 'y1',
        pointRadius: 3.5,
      },
    ],
  }

  const visitedGapChartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        labels: {
          color: '#18181B',
          font: { family: 'IBM Plex Sans', size: 12 },
        },
      },
      title: {
        display: true,
        text: 'Input size (N² vertices) vs. Nodes visited & Path cost gap',
        color: '#18181B',
        font: { family: 'IBM Plex Sans', size: 13, weight: 600 },
      },
    },
    scales: {
      x: {
        ticks: { color: '#71717A', font: { family: 'JetBrains Mono', size: 11 } },
        grid: { color: '#F4F4F5' },
      },
      y: {
        type: 'linear',
        display: true,
        position: 'left',
        beginAtZero: true,
        title: {
          display: true,
          text: 'Avg nodes visited',
          color: '#71717A',
          font: { family: 'IBM Plex Sans', size: 11 },
        },
        ticks: { color: '#71717A', font: { family: 'JetBrains Mono', size: 11 } },
        grid: { color: '#F4F4F5' },
      },
      y1: {
        type: 'linear',
        display: true,
        position: 'right',
        beginAtZero: true,
        title: {
          display: true,
          text: 'Cost optimality gap',
          color: '#B45309',
          font: { family: 'IBM Plex Sans', size: 11 },
        },
        ticks: { color: '#B45309', font: { family: 'JetBrains Mono', size: 11 } },
        grid: { drawOnChartArea: false },
      },
    },
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-[#FAFAFA]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4E7] bg-white px-5 py-3">
        <div>
          <div className="text-sm font-semibold text-[#18181B]">
            Empirical complexity benchmark
          </div>
          <div className="mt-0.5 text-xs text-[#71717A]">
            Headless sampling across{' '}
            <span className="font-mono tabular-nums">{TRIALS_PER_SIZE}</span> random mazes per size (
            <span className="font-mono tabular-nums">N ∈ {'{10, 20, 40, 60, 80, 100}'}</span>, braid{' '}
            <span className="font-mono tabular-nums">{braidPercent}%</span>,{' '}
            {weighted ? 'weighted terrain 1/5' : 'uniform terrain 1'})
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRunSuite}
            disabled={isRunning}
            className="inline-flex h-8 items-center gap-1.5 rounded border border-[#2563EB] bg-[#2563EB] px-3 text-xs font-medium text-white transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {isRunning ? 'Running suite...' : 'Run benchmark suite'}
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={results.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded border border-[#E4E4E7] bg-white px-3 text-xs font-medium text-[#18181B] transition hover:border-[#2563EB] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5 text-[#71717A]" />
            Export CSV
          </button>
        </div>
      </div>

      {results.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-6 py-16 text-center">
          <div className="text-sm font-medium text-[#18181B]">
            No benchmark dataset collected yet
          </div>
          <div className="max-w-md text-xs text-[#71717A]">
            Click Run benchmark suite to measure pure-algorithm execution time, explored nodes, and
            path-cost optimality gaps across 30 generated mazes.
          </div>
        </div>
      ) : (
        <div className="flex flex-col divide-y divide-[#E4E4E7]">
          <div className="grid grid-cols-1 divide-y divide-[#E4E4E7] xl:grid-cols-2 xl:divide-x xl:divide-y-0">
            <div className="h-80 bg-white p-4">
              <Line data={timeChartData} options={timeChartOptions} />
            </div>
            <div className="h-80 bg-white p-4">
              <Line data={visitedGapChartData} options={visitedGapChartOptions} />
            </div>
          </div>

          <div className="bg-white">
            <div className="border-b border-[#E4E4E7] bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-[#18181B]">
              Aggregated benchmark dataset ({TRIALS_PER_SIZE}-trial means)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-[#71717A]">
                  <tr>
                    <th className="px-4 py-2 font-medium">Grid (N×N)</th>
                    <th className="px-4 py-2 font-medium">Vertices (N²)</th>
                    <th className="px-4 py-2 font-medium">DFS time (ms)</th>
                    <th className="px-4 py-2 font-medium">Dijkstra time (ms)</th>
                    <th className="px-4 py-2 font-medium">DFS visited</th>
                    <th className="px-4 py-2 font-medium">Dijkstra visited</th>
                    <th className="px-4 py-2 font-medium">DFS cost</th>
                    <th className="px-4 py-2 font-medium">Dijkstra cost</th>
                    <th className="px-4 py-2 font-medium text-[#B45309]">Cost gap</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7] font-mono tabular-nums text-[#18181B]">
                  {results.map((r) => (
                    <tr key={r.gridSize} className="hover:bg-[#FAFAFA]">
                      <td className="px-4 py-2">
                        {r.gridSize}×{r.gridSize}
                      </td>
                      <td className="px-4 py-2">{r.vertices.toLocaleString()}</td>
                      <td className="px-4 py-2">{r.dfsAvgTimeMs.toFixed(3)}</td>
                      <td className="px-4 py-2">{r.dijkstraAvgTimeMs.toFixed(3)}</td>
                      <td className="px-4 py-2">{r.dfsAvgVisited.toFixed(1)}</td>
                      <td className="px-4 py-2">{r.dijkstraAvgVisited.toFixed(1)}</td>
                      <td className="px-4 py-2">{r.dfsAvgCost.toFixed(1)}</td>
                      <td className="px-4 py-2">{r.dijkstraAvgCost.toFixed(1)}</td>
                      <td className="px-4 py-2 font-medium text-[#B45309]">
                        {r.avgCostGap.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
