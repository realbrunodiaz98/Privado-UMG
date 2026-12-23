import React, { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import { DailySeriesPoint } from '../types/study';
import { formatDurationHm } from '../utils/analytics';

interface DailyHoursChartProps {
  series: DailySeriesPoint[];
}

export const DailyHoursChart: React.FC<DailyHoursChartProps> = ({ series }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<'bar'> | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const maxVal = Math.max(4, ...series.map((p) => p.studyHours));

    chartRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: series.map((p) => p.label),
        datasets: [
          {
            label: 'Estudio efectivo',
            data: series.map((p) => p.studyHours),
            backgroundColor: '#38BDF8',
            hoverBackgroundColor: '#7DD3FC',
            borderRadius: 4,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            display: false,
          },
          tooltip: {
            backgroundColor: '#0F172A',
            borderColor: '#334155',
            borderWidth: 1,
            titleColor: '#F8FAFC',
            bodyColor: '#CBD5E1',
            padding: 12,
            titleFont: {
              family: '"Plus Jakarta Sans", system-ui, sans-serif',
              weight: 'bold',
              size: 12,
            },
            bodyFont: {
              family: '"JetBrains Mono", monospace',
              size: 11,
            },
            callbacks: {
              label(context) {
                const val = Number(context.parsed.y) || 0;
                return `Estudio efectivo: ${formatDurationHm(val)}`;
              },
              afterBody(items) {
                const idx = items[0]?.dataIndex;
                if (idx === undefined) return '';
                const point = series[idx];
                if (!point) return '';
                const exTotal = point.soloExercises + point.guidedExercises;
                if (exTotal > 0) {
                  return [
                    `Ejercicios: ${point.soloExercises} propios / ${point.guidedExercises} ayuda`,
                  ];
                }
                return '';
              },
            },
          },
        },
        scales: {
          x: {
            grid: {
              display: false,
            },
            border: {
              color: '#1E293B',
            },
            ticks: {
              color: '#94A3B8',
              font: {
                family: '"JetBrains Mono", monospace',
                size: 11,
              },
            },
          },
          y: {
            beginAtZero: true,
            suggestedMax: Math.ceil(maxVal),
            border: {
              display: false,
            },
            grid: {
              color: 'rgba(30, 41, 59, 0.85)',
            },
            ticks: {
              color: '#94A3B8',
              stepSize: 1,
              font: {
                family: '"JetBrains Mono", monospace',
                size: 11,
              },
              callback(value) {
                return `${value}h`;
              },
            },
          },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [series]);

  return (
    <div className="relative h-64 w-full">
      <canvas ref={canvasRef} aria-label="Gráfica de barras de horas estudiadas por día" />
    </div>
  );
};
