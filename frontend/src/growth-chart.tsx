import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { WorkspaceView } from '../../shared/workspace.ts';

export default function GrowthChart({ growth }: { growth: WorkspaceView['growth'] }) {
  return <div className="chart" role="img" aria-label={growth.map(point => `${point.month}: ${point.customers} customers added`).join(', ')}>
    <ResponsiveContainer width="100%" height={220} minWidth={1}>
      <BarChart data={growth} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-line)" />
        <XAxis dataKey="month" axisLine={false} tickLine={false} fontSize={11} />
        <YAxis allowDecimals={false} axisLine={false} tickLine={false} fontSize={11} />
        <Tooltip cursor={{ fill: 'var(--color-orange-soft)' }} />
        <Bar name="Customers added" dataKey="customers" fill="var(--color-orange-primary)" maxBarSize={45} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  </div>;
}
