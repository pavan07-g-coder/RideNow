/**
 * Lightweight responsive SVG analytics charts for Admin & Operator dashboards.
 */
export function RevenueBarChart({ data = [] }) {
  const safeData = data.length
    ? data
    : [
        { _id: 'Day 1', revenue: 0, transactions: 0 },
      ];
  const maxVal = Math.max(100, ...safeData.map((d) => d.revenue || 0));

  return (
    <div className="w-full">
      <div className="flex items-end gap-2 h-48 pt-6 pb-2 px-1">
        {safeData.map((item) => {
          const pct = Math.max(6, Math.round(((item.revenue || 0) / maxVal) * 100));
          return (
            <div key={item._id} className="flex-1 flex flex-col items-center gap-1.5 group min-w-[28px]">
              <span className="text-[10px] font-semibold text-sky-300 opacity-85 group-hover:opacity-100">
                ₹{item.revenue || 0}
              </span>
              <div className="w-full flex items-end justify-center h-32 bg-slate-900/60 rounded-lg overflow-hidden p-1">
                <div
                  style={{ height: `${pct}%` }}
                  className="w-full max-w-[34px] rounded-md bg-gradient-to-t from-blue-600 to-sky-400 transition-all duration-300 group-hover:brightness-110"
                  title={`${item._id}: ₹${item.revenue} (${item.transactions} txns)`}
                />
              </div>
              <span className="text-[10px] text-slate-400 truncate max-w-full">
                {String(item._id).slice(5) || item._id}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CategoryBreakdownChart({ items = [] }) {
  const total = items.reduce((s, i) => s + (i.count || 0), 0) || 1;
  const colors = {
    bike: '#38BDF8',
    auto: '#F59E0B',
    cab: '#2563EB',
  };

  return (
    <div className="space-y-3">
      {items.length === 0 ? (
        <p className="text-xs text-slate-400 py-6 text-center">No ride category data yet.</p>
      ) : (
        items.map((item) => {
          const pct = Math.round(((item.count || 0) / total) * 100);
          const color = colors[item._id] || '#38BDF8';
          return (
            <div key={item._id} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-semibold uppercase text-slate-200">{item._id}</span>
                <span className="text-slate-400">
                  {item.count} rides ({pct}%) · ₹{item.revenue || 0}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-900 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${pct}%`, backgroundColor: color }}
                />
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
