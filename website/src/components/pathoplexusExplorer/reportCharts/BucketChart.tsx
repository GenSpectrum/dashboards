import { useState, type FC, type ReactNode } from 'react';

import { Tooltip } from './Tooltip.tsx';
import { useWidth } from './useWidth.ts';
import { bucketLabel, bucketTick } from '../../../pathoplexusExplorer/domain/dates.ts';

const MARGIN = { top: 8, right: 10, bottom: 26, left: 52 };
const TITLED_MARGIN = { top: 8, right: 10, bottom: 42, left: 64 };
/** The width of a character of the axis labels, and the room between two labels. */
const LABEL_CHARACTER = 7;
const LABEL_GAP = 16;

export type BucketFrame = {
    innerWidth: number;
    innerHeight: number;
    step: number;
    x: (index: number) => number;
    y: (value: number) => number;
};

type BucketChartProps = {
    buckets: readonly string[];
    height: number;
    ariaLabel: string;
    top: number;
    ticks: readonly { value: number; label: string }[];
    xTitle?: string;
    yTitle?: string;
    tooltip: (index: number) => ReactNode;
    children: (frame: BucketFrame) => ReactNode;
};

export const BucketChart: FC<BucketChartProps> = ({
    buckets,
    height,
    ariaLabel,
    top,
    ticks,
    xTitle,
    yTitle,
    tooltip,
    children,
}) => {
    const [ref, width] = useWidth<HTMLDivElement>();
    // The pointer position and the buckets it was over, so that a tooltip ends when the chart changes under the pointer.
    const [hovering, setHovering] = useState<{ x: number; y: number; on: string } | undefined>();
    const pointer = hovering?.on === buckets.join() ? hovering : undefined;
    const margin = xTitle === undefined && yTitle === undefined ? MARGIN : TITLED_MARGIN;
    const innerWidth = Math.max(10, width - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;
    const step = innerWidth / Math.max(1, buckets.length);
    // Labels keep apart by the width of the longest of them.
    const longest = Math.max(0, ...buckets.map((bucket) => bucketTick(bucket, 0, 1).length));
    const labeled = Math.min(12, Math.floor(innerWidth / (longest * LABEL_CHARACTER + LABEL_GAP)));
    const hovered = pointer === undefined ? -1 : Math.floor((pointer.x - margin.left) / step);
    const hover =
        pointer !== undefined && hovered >= 0 && hovered < buckets.length ? { ...pointer, index: hovered } : undefined;
    const frame: BucketFrame = {
        innerWidth,
        innerHeight,
        step,
        x: (index) => index * step + step / 2,
        y: (value) => innerHeight - (Math.min(value, top) / top) * innerHeight,
    };

    return (
        <div ref={ref} className='relative w-full'>
            <svg
                width={width}
                height={height}
                role='img'
                aria-label={ariaLabel}
                onMouseLeave={() => setHovering(undefined)}
                onMouseMove={(event) => {
                    const box = event.currentTarget.getBoundingClientRect();
                    setHovering({ x: event.clientX - box.left, y: event.clientY - box.top, on: buckets.join() });
                }}
            >
                <g transform={`translate(${margin.left},${margin.top})`}>
                    {ticks.map((tick) => (
                        <g key={tick.value}>
                            <line
                                x1={0}
                                x2={innerWidth}
                                y1={frame.y(tick.value)}
                                y2={frame.y(tick.value)}
                                stroke={tick.value === 0 ? '#c3c2b7' : '#e1e0d9'}
                            />
                            <text
                                x={-6}
                                y={frame.y(tick.value)}
                                dy='0.32em'
                                textAnchor='end'
                                className='chart-label fill-stone-500'
                            >
                                {tick.label}
                            </text>
                        </g>
                    ))}
                    {hover !== undefined && (
                        <rect x={hover.index * step} y={0} width={step} height={innerHeight} fill='#f0efec' />
                    )}
                    {children(frame)}
                    {buckets.map((bucket, index) => {
                        const tick = bucketTick(bucket, index, buckets.length, labeled);
                        // The last label ends with its bar, so that it stays within the chart.
                        const last = index === buckets.length - 1;
                        return tick === '' ? null : (
                            <text
                                key={bucket}
                                x={last ? frame.x(index) + step / 2 : frame.x(index)}
                                y={innerHeight + 16}
                                textAnchor={last ? 'end' : 'middle'}
                                className='chart-label fill-stone-500'
                            >
                                {tick}
                            </text>
                        );
                    })}
                    {xTitle !== undefined && (
                        <text
                            x={innerWidth / 2}
                            y={innerHeight + 34}
                            textAnchor='middle'
                            className='chart-label fill-stone-600'
                        >
                            {xTitle}
                        </text>
                    )}
                    {yTitle !== undefined && (
                        <text
                            transform={`translate(${14 - margin.left},${innerHeight / 2}) rotate(-90)`}
                            textAnchor='middle'
                            className='chart-label fill-stone-600'
                        >
                            {yTitle}
                        </text>
                    )}
                </g>
            </svg>
            {hover !== undefined && (
                <Tooltip x={hover.x} y={hover.y} width={width}>
                    <div className='mb-1 font-semibold'>{bucketLabel(buckets[hover.index])}</div>
                    {tooltip(hover.index)}
                </Tooltip>
            )}
        </div>
    );
};
