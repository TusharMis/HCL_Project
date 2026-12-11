import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldAlert,
  Clock,
  CreditCard,
  Store,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api, extractApiError } from '../services/api';
import {
  formatGapSeconds,
  formatINRExact,
  formatNumber,
} from '../utils/formatters';
import { FraudLabelBadge, RiskBadge } from './RiskBadge';

export function TransactionDetailDrawer({ transactionId, onClose }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!transactionId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getTransactionDetail(transactionId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(extractApiError(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [transactionId]);

  if (!transactionId) return null;

  const txn = data?.transaction;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-slate-800 bg-[#0D131F] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-sm font-semibold text-slate-100">
                {transactionId}
              </span>
              {txn && <RiskBadge level={txn.risk_level} />}
              {txn && <FraudLabelBadge isFraud={txn.is_fraud} />}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Scored Transaction Record &amp; Rule Evaluation Trace
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-slate-200"
            aria-label="Close transaction detail"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {loading && (
            <div className="space-y-3">
              <div className="h-24 animate-pulse rounded-xl bg-slate-800/50" />
              <div className="h-40 animate-pulse rounded-xl bg-slate-800/50" />
              <div className="h-32 animate-pulse rounded-xl bg-slate-800/50" />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
              {error}
            </div>
          )}

          {txn && !loading && (
            <>
              {/* Amount & Score Banner */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-[#111827] p-4 sm:grid-cols-3">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-slate-500">
                    Transaction Amount
                  </span>
                  <div className="mt-1 tabular-nums text-lg font-semibold text-slate-100">
                    {formatINRExact(txn.amount, 2)}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-slate-500">
                    Combined Risk Score
                  </span>
                  <div className="mt-1 tabular-nums text-lg font-semibold text-blue-400">
                    {Number(txn.risk_score).toFixed(2)}
                    <span className="ml-1.5 text-xs font-normal text-slate-500">
                      / 1.00
                    </span>
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <span className="text-[11px] uppercase tracking-wider text-slate-500">
                    Engine Decision
                  </span>
                  <div className="mt-1 text-sm font-medium text-slate-200">
                    {txn.combined_flag === 1
                      ? 'Flagged (Score ≥ 0.4)'
                      : 'Not Flagged'}
                  </div>
                </div>
              </div>

              {/* Core Attributes */}
              <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Transaction Attributes
                </h3>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  <div>
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <CreditCard className="h-3.5 w-3.5" /> Card ID
                    </dt>
                    <dd className="mt-0.5 font-mono font-medium text-slate-200">
                      {txn.card_id}
                      <span className="ml-1.5 font-sans text-[11px] text-slate-400">
                        ({txn.card_tier} · Home: {txn.home_city})
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <Clock className="h-3.5 w-3.5" /> Timestamp
                    </dt>
                    <dd className="mt-0.5 font-mono text-slate-200">
                      {txn.txn_ts}
                    </dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <Store className="h-3.5 w-3.5" /> Merchant
                    </dt>
                    <dd className="mt-0.5 font-medium text-slate-200">
                      {txn.merchant_name}{' '}
                      <span className="font-mono text-slate-400">
                        ({txn.merchant_id})
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Merchant Category</dt>
                    <dd className="mt-0.5 font-medium text-slate-200">
                      {txn.merchant_category}
                    </dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <MapPin className="h-3.5 w-3.5" /> Transaction City
                    </dt>
                    <dd className="mt-0.5 font-medium text-slate-200">
                      {txn.city}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Ground Truth Label</dt>
                    <dd className="mt-0.5 font-medium text-slate-200">
                      {txn.is_fraud === 1
                        ? '1 (Synthetic Labelled Fraud)'
                        : '0 (Legitimate)'}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Sequence & Velocity Signals */}
              <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Sequence &amp; Threshold Signals
                </h3>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-slate-800/80 bg-[#0D131F] p-3">
                    <div className="text-slate-500">Previous Txn Gap</div>
                    <div className="mt-1 tabular-nums text-sm font-semibold text-slate-200">
                      {formatGapSeconds(
                        txn.gap_seconds ?? txn.seconds_since_prev_card_txn
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800/80 bg-[#0D131F] p-3">
                    <div className="text-slate-500">Trailing 10m Card Txns</div>
                    <div className="mt-1 tabular-nums text-sm font-semibold text-slate-200">
                      {formatNumber(txn.txn_count_10m)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800/80 bg-[#0D131F] p-3">
                    <div className="text-slate-500">R1 Category/Card Threshold</div>
                    <div className="mt-1 tabular-nums text-sm font-semibold text-slate-200">
                      {formatINRExact(txn.r1_threshold_inr, 2)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800/80 bg-[#0D131F] p-3">
                    <div className="text-slate-500">Data Flags</div>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                      <span
                        className={`rounded px-1.5 py-0.5 ${
                          txn.is_night === 1
                            ? 'bg-blue-500/15 text-blue-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        Night: {txn.is_night === 1 ? 'Yes' : 'No'}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 ${
                          txn.is_rapid_repeat === 1
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        Rapid Repeat: {txn.is_rapid_repeat === 1 ? 'Yes' : 'No'}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 ${
                          txn.amount_outlier_iqr === 1
                            ? 'bg-slate-700 text-slate-200'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        Global IQR: {txn.amount_outlier_iqr === 1 ? 'Outlier' : 'Normal'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Rule Results Breakdown */}
              <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Rule Engine Breakdown
                </h3>
                <div className="space-y-2 text-xs">
                  {[
                    {
                      code: 'R1_HIGH_AMOUNT',
                      label: 'R1 High Amount',
                      weight: '0.40',
                      hit: txn.r1_high_amount === 1,
                    },
                    {
                      code: 'R2_VELOCITY',
                      label: 'R2 Velocity (≥3 in 10m)',
                      weight: '0.40',
                      hit: txn.r2_velocity === 1,
                    },
                    {
                      code: 'R3_ODD_HOUR_OR_SHIFT',
                      label: 'R3 Odd Hour or Shift',
                      weight: '0.20',
                      hit: txn.r3_odd_hour_or_shift === 1,
                    },
                  ].map((r) => (
                    <div
                      key={r.code}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2.5 ${
                        r.hit
                          ? 'border-blue-500/30 bg-blue-500/8'
                          : 'border-slate-800 bg-[#0D131F]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {r.hit ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-slate-600" />
                        )}
                        <span
                          className={
                            r.hit ? 'font-medium text-slate-100' : 'text-slate-400'
                          }
                        >
                          {r.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[11px] text-slate-500">
                          wt {r.weight}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            r.hit
                              ? 'bg-red-500/15 text-red-300'
                              : 'bg-slate-800 text-slate-500'
                          }`}
                        >
                          {r.hit ? 'TRIGGERED' : 'CLEAR'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Explanations */}
                <div className="mt-3 space-y-1.5 rounded-lg border border-slate-800/80 bg-[#0D131F] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                    <ShieldAlert className="h-3.5 w-3.5 text-blue-400" />
                    Rule Evaluation Summary
                  </div>
                  {(data?.explanations || []).map((line, i) => (
                    <p key={i} className="text-xs leading-relaxed text-slate-400">
                      • {line}
                    </p>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {txn && (
          <div className="flex items-center justify-between border-t border-slate-800 bg-[#0A0F1A] px-6 py-3">
            <span className="text-[11px] text-slate-500">
              Offline synthetic evaluation · No live card actions
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(`/investigation?txn=${encodeURIComponent(txn.transaction_id)}`);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/15 px-3 py-1.5 text-xs font-medium text-blue-300 transition hover:bg-blue-500/25"
            >
              Inspect Card Timeline
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
