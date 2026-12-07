import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { formatPrice, formatUsd } from "./services/geckoTerminal.js";

function ChartTooltip({ active, payload, label, valueType = "usd" }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <span>{label}</span>
      {payload.map((item) => (
        <strong key={item.dataKey} style={{ color: item.color || "#d8c2ff" }}>
          {item.name}: {valueType === "usd" ? formatUsd(item.value) : formatPrice(item.value)}
        </strong>
      ))}
    </div>
  );
}

export default function DashboardCharts({ type, data = [], metric = "Price", colors = [], height = 300, onOpenPool }) {
  if (type === "volume") {
    return (
      <div className="live-chart-area live-volume-chart-area" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 8, right: 14, left: 4, bottom: 8 }}>
            <CartesianGrid stroke="#252744" strokeDasharray="3 4" horizontal={false} />
            <XAxis type="number" tick={{ fill: "#8990ac", fontSize: 10 }} tickFormatter={formatUsd} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="pair" tick={{ fill: "#c9cce0", fontSize: 11 }} axisLine={false} tickLine={false} interval={0} width={112} />
            <Tooltip content={<ChartTooltip />} />
            <Bar isAnimationActive={false} dataKey="volumeUsd" name="24H volume" fill="#a855f7" radius={[0, 5, 5, 0]} cursor={onOpenPool?"pointer":"default"} onClick={entry=>{const pool=entry?.payload||entry;if(pool?.address)onOpenPool?.(pool)}} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (type === "dex") {
    const visible = data.filter((dex) => dex.liquidityCount > 0);
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={visible} dataKey="liquidityUsd" nameKey="name" innerRadius="58%" outerRadius="84%" paddingAngle={2} stroke="none" isAnimationActive={false}>
            {visible.map((dex, index) => <Cell key={dex.name} fill={colors[index % colors.length]} />)}
          </Pie>
          <Tooltip formatter={(value) => formatUsd(value)} />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  if (type === "history") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        {metric === "Price" ? (
          <AreaChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
            <defs>
              <linearGradient id="poolPriceFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#a855f7" stopOpacity={0.34} />
                <stop offset="100%" stopColor="#a855f7" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#252744" strokeDasharray="3 4" vertical={false} />
            <XAxis dataKey="time" tick={{ fill: "#8990ac", fontSize: 9 }} tickLine={false} axisLine={false} minTickGap={28} />
            <YAxis tick={{ fill: "#8990ac", fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={formatPrice} width={78} domain={["auto", "auto"]} />
            <Tooltip content={<ChartTooltip valueType="price" />} />
            <Area type="monotone" dataKey="close" name="Close" stroke="#bd83ff" strokeWidth={2} fill="url(#poolPriceFill)" dot={false} isAnimationActive={false} />
          </AreaChart>
        ) : (
          <BarChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
            <CartesianGrid stroke="#252744" strokeDasharray="3 4" vertical={false} />
            <XAxis dataKey="time" tick={{ fill: "#8990ac", fontSize: 9 }} tickLine={false} axisLine={false} minTickGap={28} />
            <YAxis tick={{ fill: "#8990ac", fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={formatUsd} width={78} />
            <Tooltip content={<ChartTooltip />} />
            <Bar dataKey="volumeUsd" name="Volume" fill="#27c9b4" radius={[3, 3, 0, 0]} isAnimationActive={false} />
          </BarChart>
        )}
      </ResponsiveContainer>
    );
  }

  return null;
}
