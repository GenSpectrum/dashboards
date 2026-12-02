import { expect, test } from 'vitest';
import { render } from 'vitest-browser-react';

import { BucketChart } from './BucketChart.tsx';

function chart(buckets: readonly string[]) {
    const values = buckets.map((_, index) => index + 1);
    return (
        <div style={{ width: 600 }}>
            <BucketChart
                buckets={buckets}
                height={200}
                ariaLabel='Sequences over time'
                top={10}
                ticks={[]}
                tooltip={(index) => <div>{values[index].toLocaleString()} sequences</div>}
            >
                {() => null}
            </BucketChart>
        </div>
    );
}

test('a chart whose buckets change under the pointer ends its tooltip', async () => {
    const months = ['2024-01', '2024-02', '2024-03', '2024-04', '2024-05', '2024-06'];
    const screen = await render(chart(months));
    const svg = screen.getByRole('img', { name: 'Sequences over time' }).element();
    const box = svg.getBoundingClientRect();
    svg.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: box.right - 15, clientY: box.top + 50 }));
    await expect.element(screen.getByText('6 sequences')).toBeVisible();

    await screen.rerender(chart(['2024-01', '2024-02']));

    await expect.element(screen.getByText('6 sequences')).not.toBeInTheDocument();
});
