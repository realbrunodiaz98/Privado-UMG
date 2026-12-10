import React, { useEffect, useRef } from 'react';
import Chart, { Plugin } from 'chart.js/auto';
import { DailySeriesPoint } from '../types/study';

interface DailyHoursChartProps {
  series: DailySeriesPoint[];
}

const DAILY_STUDY_PACE = 24 / 7; // ~3.43 h/day to hit 24h/week

const paceReferenceLinePlugin: Plugin<'bar'> = {
  id: 'paceReferenceLine',
  afterDatasetsDraw(chart) {
    const { ctx, chartArea, scales } = chart;
    const yScale = scales.y;
    if (!yScale || !chartArea) return;

    const yPos = yScale.getPixelForValue(DAILY_STUDY_PACE);
    if (yPos < chartArea.top || yPos > chartArea.bottom) return;

    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1;
    ctx.moveTo(chartArea.left, yPos);
    ctx.lineTo(chartArea.right, yPos);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('Ritmo 24h/sem (3.4h/d)', chartArea.right - 2, yPos - 5);
    ctx.restore();
  },
};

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

    const maxVal = Math.max(
      4.5,
      ...series.map((p) => Math.max(p.studyHours, p.jobSearchHours))
    );

    chartRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: series.map((p) => p.label),
        datasets: [
          {
            label: 'Estudio efectivo (h)',
            data: series.map((p) => p.studyHours),
            backgroundColor: '#38BDF8',
            hoverBackgroundColor: '#7DD3FC',
            borderRadius: 4,
            maxBarThickness: 24,
          },
          {
            label: 'Búsqueda empleo (h)',
            data: series.map((p) => p.jobSearchHours),
            backgroundColor: '#F59E0B',
            hoverBackgroundColor: '#FBBF24',
            borderRadius: 4,
            maxBarThickness: 24,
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
            position: 'top',
            align: 'end',
            labels: {
              color: '#CBD5E1',
              boxWidth: 10,
              boxHeight: 10,
              usePointStyle: true,
              pointStyle: 'rectRounded',
              padding: 16,
              font: {
                family: '"Public Sans", system-ui, sans-serif',
                size: 12,
              },
            },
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
              afterBody(items) {
                const idx = items[0]?.dataIndex;
                if (idx === undefined) return '';
                const point = series[idx];
                if (!point) return '';
                const lines: string[] = [];
                if (point.applications > 0) {
                  lines.push(`Aplicaciones: ${point.applications}`);
                }
                const exTotal = point.soloExercises + point.guidedExercises;
                if (exTotal > 0) {
                  lines.push(
                    `Ejercicios: ${point.soloExercises} propios / ${point.guidedExercises} ayuda`
                  );
                }
                return lines;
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
      plugins: [paceReferenceLinePlugin],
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
      <canvas ref={canvasRef} aria-label="Gráfica de barras de horas estudiadas y empleo por día" />
    </div>
  );
};
