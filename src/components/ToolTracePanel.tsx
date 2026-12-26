import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Code2, X } from 'lucide-react';
import type { ToolTraceItem } from '../types';

function friendlySteps(traces: ToolTraceItem[]): { label: string; ok: boolean; detail?: string; latency?: number }[] {
  const steps: { label: string; ok: boolean; detail?: string; latency?: number }[] = [];
  for (const t of traces) {
    const sum = (t.result_summary || {}) as Record<string, any>;
    switch (t.tool) {
      case 'search_restaurants':
        steps.push({
          label: t.ok ? `Searching restaurants (${sum.count ?? 0} found)` : 'Searching restaurants',
          ok: t.ok,
          detail: t.error || (sum.injections_neutralized ? `${sum.injections_neutralized} prompt injection(s) neutralized` : undefined),
          latency: t.latency_ms,
        });
        break;
      case 'get_menu':
        steps.push({
          label: t.ok
            ? `Checking menu availability${sum.restaurant ? ` (${sum.restaurant})` : ''}`
            : 'Checking menu availability',
          ok: t.ok,
          detail: t.error || undefined,
          latency: t.latency_ms,
        });
        if (t.ok && typeof sum.excluded_unsafe_count === 'number') {
          steps.push({
            label: `Validating dietary preferences & checking allergens (${sum.excluded_unsafe_count} excluded)`,
            ok: true,
          });
        }
        break;
      case 'add_to_cart':
        steps.push({
          label: t.ok ? 'Adding items to cart' : 'Adding items to cart (blocked)',
          ok: t.ok,
          detail: t.error || undefined,
          latency: t.latency_ms,
        });
        break;
      case 'view_cart':
        steps.push({
          label: t.ok ? `Checking cart totals (₹${sum.total ?? 0})` : 'Checking cart totals',
          ok: t.ok,
          detail: t.error || undefined,
          latency: t.latency_ms,
        });
        break;
      case 'preview_order':
        steps.push({
          label: t.ok
            ? `Generating order preview${sum.confirmation_id ? ` (${sum.confirmation_id})` : ''}`
            : 'Generating order preview',
          ok: t.ok,
          detail: t.error || undefined,
          latency: t.latency_ms,
        });
        break;
      case 'place_order':
        steps.push({
          label: t.ok ? `Placing order${sum.order_id ? ` (#${sum.order_id})` : ''}` : 'Placing order (blocked)',
          ok: t.ok,
          detail: t.error || undefined,
          latency: t.latency_ms,
        });
        break;
      case 'track_order':
        steps.push({
          label: t.ok ? `Tracking order${sum.status ? ` (${String(sum.status).replace('_', ' ')})` : ''}` : 'Tracking order',
          ok: t.ok,
          detail: t.error || undefined,
          latency: t.latency_ms,
        });
        break;
      case 'cancel_order':
        steps.push({
          label: t.ok ? 'Cancelling order' : 'Cancelling order (blocked)',
          ok: t.ok,
          detail: t.error || undefined,
          latency: t.latency_ms,
        });
        break;
      default:
        steps.push({ label: t.tool, ok: t.ok, detail: t.error || undefined, latency: t.latency_ms });
    }
  }
  return steps;
}

export const ToolTracePanel: React.FC<{ traces: ToolTraceItem[] }> = ({ traces }) => {
  const [showRaw, setShowRaw] = useState(false);
  if (!traces || traces.length === 0) return null;

  const steps = friendlySteps(traces);
  const hasFailure = traces.some((t) => !t.ok);

  return (
    <div
      className={`mt-2 rounded-2xl border overflow-hidden ${
        hasFailure ? 'border-rose-200 bg-rose-50/50' : 'border-twiggy-100 bg-twiggy-50/60'
      }`}
    >
      <div className="px-3.5 py-2.5 space-y-1.5">
        {steps.map((s, idx) => (
          <div key={idx} className="flex items-start justify-between gap-2 text-xs">
            <div className="flex items-start gap-2 min-w-0">
              <span
                className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                  s.ok ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                }`}
              >
                {s.ok ? <Check className="w-3 h-3" strokeWidth={3} /> : <X className="w-3 h-3" strokeWidth={3} />}
              </span>
              <div className="min-w-0">
                <p className={`font-semibold leading-snug ${s.ok ? 'text-slate-700' : 'text-rose-700'}`}>{s.label}</p>
                {s.detail && <p className={`text-[11px] mt-0.5 ${s.ok ? 'text-twiggy-700' : 'text-rose-600'}`}>{s.detail}</p>}
              </div>
            </div>
            {s.latency != null && <span className="text-[10px] font-mono text-slate-400 shrink-0">{s.latency} ms</span>}
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setShowRaw(!showRaw)}
        className="w-full px-3.5 py-1.5 border-t border-twiggy-100/80 flex items-center justify-between text-[11px] font-semibold text-twiggy-700 hover:bg-twiggy-100/60"
      >
        <span className="inline-flex items-center gap-1.5">
          <Code2 className="w-3.5 h-3.5" />
          Technical MCP Trace ({traces.length} call{traces.length > 1 ? 's' : ''})
        </span>
        {showRaw ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
      </button>

      {showRaw && (
        <div className="px-3 pb-3 pt-2 space-y-2 border-t border-twiggy-100/80 bg-white/60">
          {traces.map((t, i) => (
            <div key={i} className="rounded-lg bg-white border border-slate-200/80 p-2 text-[11px] font-mono break-all">
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <span className={`font-bold ${t.ok ? 'text-emerald-700' : 'text-rose-600'}`}>{t.tool}</span>
                <span className="text-slate-400">{t.latency_ms} ms</span>
              </div>
              <div className="text-slate-600">
                <span className="text-slate-400">args: </span>
                {JSON.stringify(t.arguments)}
              </div>
              <div className="text-slate-700 mt-0.5">
                <span className="text-slate-400">result: </span>
                {JSON.stringify(t.result_summary)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
