// Dashboard 2: Batch comparison. Average ratings per batch, and the response
// rate for every batch-module (unique learners who responded / learners in the batch x 100).
// Below 50% is flagged "Low Response". Each batch-module also gets a severity badge for its
// overall rating, and ?band=… (from the Overview's Programme health panel) shows one band only.
import type { Metadata } from "next";
import { supabaseSession } from "@/lib/supabase/session";
import { describeFilters, flatParams, loadFilterOptions, parseFilters, rpcArgs, type SearchParams } from "@/lib/dashboard/filters";
import FilterBar from "@/components/dashboard/FilterBar";
import { MetricBars } from "@/components/dashboard/charts";
import { Badge, Card, Empty, ErrorBox, PageHeader, Rating, RateSeverity, RatingSeverity, SmallSample, TableWrap, Td, Th, fmt, withParams } from "@/components/dashboard/ui";
import { RATE_BAND_INFO, RATING_BAND_INFO, parseBand, rateBand, ratingBand, type HealthRow } from "@/lib/dashboard/severity";
import Link from "next/link";

export const metadata: Metadata = { title: "Batch comparison · Echo" };

type BatchRow = {
  batch_code: string; course: string; start_date: string; learners: number; responses: number;
  teaching: number | null; content: number | null; pace: number | null; overall: number | null;
  response_rate: number | null; low_response_modules: number | null;
};

export default async function BatchesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const filters = parseFilters(sp);
  const current = flatParams(sp);
  const sb = await supabaseSession();
  const [options, batchesRes, ratesRes] = await Promise.all([
    loadFilterOptions(sb),
    sb.rpc("dash_batches", rpcArgs(filters)),
    sb.rpc("dash_health", rpcArgs(filters)),
  ]);
  const batches = (batchesRes.data ?? []) as BatchRow[];
  const allRates = (ratesRes.data ?? []) as HealthRow[];
  const band = parseBand(current.band);
  const rates = band
    ? allRates.filter((r) => (band.kind === "rating" ? ratingBand(r.overall, r.responses) : rateBand(r.rate)) === band.band)
    : allRates;
  const bandInfo = band ? (band.kind === "rating" ? RATING_BAND_INFO[band.band] : RATE_BAND_INFO[band.band]) : null;
  const error = batchesRes.error ?? ratesRes.error;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Batch" accent="comparison" description={describeFilters(filters, options)} />
      <FilterBar options={options} current={current} />
      {error && <ErrorBox message={error.message} />}

      {!error && batches.length === 0 && <Empty title="No batches match these filters" />}
      {batches.length > 0 && (
        <>
          <Card title="Average ratings by batch">
            <MetricBars data={batches.map((b) => ({ label: b.batch_code, teaching: b.teaching, content: b.content, pace: b.pace, overall: b.overall }))} />
          </Card>

          <TableWrap>
            <thead>
              <tr>
                <Th>Batch</Th><Th>Course</Th><Th right>Responses</Th><Th right>Teaching</Th><Th right>Content</Th>
                <Th right>Pace</Th><Th right>Overall</Th><Th right>Response rate</Th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.batch_code}>
                  <Td><span className="font-mono font-semibold">{b.batch_code}</span></Td>
                  <Td>{b.course}</Td>
                  <Td right mono>{b.responses}<SmallSample n={b.responses} /></Td>
                  <Td right><Rating value={b.teaching} /></Td>
                  <Td right><Rating value={b.content} /></Td>
                  <Td right><Rating value={b.pace} /></Td>
                  <Td right><Rating value={b.overall} /></Td>
                  <Td right>
                    <span className="font-mono tabular-nums">{fmt(b.response_rate, 1)}%</span>
                    {(b.low_response_modules ?? 0) > 0 && (
                      <span className="ml-2"><Badge tone="danger">{b.low_response_modules} low</Badge></span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <p className="-mt-2 text-xs text-subtle">
            A batch&apos;s response rate is the average of its module response rates (below). Ratings use clean data only.
          </p>

          <Card
            title="Health per batch-module"
            right={<span className="text-xs text-subtle">Response rate = unique learners who responded ÷ learners in batch × 100</span>}
          >
            {band && bandInfo && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">Showing {band.kind === "rating" ? "overall rating" : "response rate"}:</span>
                <Badge tone={bandInfo.tone}>{bandInfo.label}</Badge>
                <span className="text-xs text-subtle">({bandInfo.rule}) · {rates.length} of {allRates.length}</span>
                <Link href={withParams("/dashboard/batches", current, { band: null })} className="text-xs text-brand-ink hover:underline">
                  Show all
                </Link>
              </div>
            )}
            {rates.length === 0 ? (
              <Empty title="No batch-modules in this band">Try another band, or clear the filters.</Empty>
            ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="text-left"><Th>Batch</Th><Th>Module</Th><Th>Trainer</Th><Th right>Overall</Th><Th>Rating</Th><Th right>Responded</Th><Th right>Rate</Th><Th>Response</Th></tr>
                </thead>
                <tbody>
                  {rates.map((r) => {
                    const low = Number(r.rate) < 50;
                    const tone = RATE_BAND_INFO[rateBand(r.rate)].tone;
                    return (
                    <tr key={r.batch_module_id} className="border-t border-line">
                      <Td mono>{r.batch_code}</Td>
                      <Td>{r.module_name}</Td>
                      <Td>{r.trainer_name}</Td>
                      <Td right><Rating value={r.overall} /><SmallSample n={r.responses} /></Td>
                      <Td><RatingSeverity overall={r.overall} responses={r.responses} /></Td>
                      <Td right mono>{r.responders} / {r.learners}</Td>
                      <Td right>
                        <div className="flex items-center justify-end gap-2">
                          <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-line sm:block" aria-hidden="true">
                            <div className={`h-full rounded-full ${tone === "danger" ? "bg-danger" : tone === "orange" ? "bg-orange" : tone === "warn" ? "bg-warn" : tone === "info" ? "bg-info" : "bg-ok"}`} style={{ width: `${Math.min(100, Number(r.rate))}%` }} />
                          </div>
                          <span className="font-mono tabular-nums">{fmt(r.rate, 1)}%</span>
                        </div>
                      </Td>
                      <Td>
                        {low ? (
                          <Link href={withParams("/dashboard/pending", current, { bm: String(r.batch_module_id), band: null })} title="See who has not responded">
                            <Badge tone={tone}>Low Response →</Badge>
                          </Link>
                        ) : (
                          <RateSeverity rate={r.rate} />
                        )}
                      </Td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
