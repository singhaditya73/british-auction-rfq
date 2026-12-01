import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  SERVICE_TYPES,
  SERVICE_TYPE_LABELS,
  TRIGGER_LABELS,
  createRfqSchema,
  type CreateRfqInput,
  type TriggerType,
} from "@gavel/shared";
import { api, ApiError } from "../lib/api";
import {
  formatDate,
  formatDateTimeShort,
  formatTime,
  localDateTimeToIso,
  timeZoneName,
  toLocalDateInput,
  toLocalDateTimeInput,
} from "../lib/format";
import { cn } from "../lib/cn";
import { Field, FormSection } from "../components/Field";
import { useToast } from "../components/Toasts";
import {
  AlertIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  InfoIcon,
  RefreshIcon,
  ShieldIcon,
} from "../components/Icons";

const triggerOptions: Array<{
  key: "triggerOnBid" | "triggerOnAnyRankChange" | "triggerOnL1Change";
  type: TriggerType;
  title: string;
  description: string;
}> = [
  {
    key: "triggerOnBid",
    type: "BID_RECEIVED",
    title: "A bid is received",
    description: "Any new quote submitted inside the trigger window adds time.",
  },
  {
    key: "triggerOnAnyRankChange",
    type: "ANY_RANK_CHANGE",
    title: "Any rank changes",
    description: "A supplier moving up or down the ladder counts as activity.",
  },
  {
    key: "triggerOnL1Change",
    type: "L1_RANK_CHANGE",
    title: "The lowest bidder changes",
    description: "Only a change at L1 — the top of the board — extends the close.",
  },
];

function generateReference(): string {
  const now = new Date();
  const stamp = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}`;
  return `RFQ-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`;
}

function makeDefaults(): CreateRfqInput {
  const now = new Date();
  now.setSeconds(0, 0);
  now.setMinutes(now.getMinutes() + (15 - (now.getMinutes() % 15)));
  const close = new Date(now.getTime() + 3 * 3_600_000);
  const forced = new Date(close.getTime() + 45 * 60_000);
  const pickup = new Date(now.getTime() + 2 * 86_400_000);

  return {
    name: "",
    reference: generateReference(),
    origin: "",
    destination: "",
    serviceType: "FTL",
    pickupDate: toLocalDateInput(pickup),
    bidStartAt: toLocalDateTimeInput(now),
    bidCloseAt: toLocalDateTimeInput(close),
    forcedCloseAt: toLocalDateTimeInput(forced),
    triggerWindowMinutes: 10,
    extensionMinutes: 5,
    triggerOnBid: true,
    triggerOnAnyRankChange: true,
    triggerOnL1Change: true,
  };
}

export function NewAuctionPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [initialValues] = useState(makeDefaults);

  const form = useForm<CreateRfqInput>({
    resolver: zodResolver(createRfqSchema),
    defaultValues: initialValues,
  });

  const mutation = useMutation({
    mutationFn: (payload: CreateRfqInput) => api.createAuction(payload),
    onSuccess: (auction) => {
      void queryClient.invalidateQueries({ queryKey: ["auctions"] });
      toast.push({
        tone: "success",
        title: "Auction opened",
        description: `${auction.reference} is on the floor. Bidding opens at ${formatDateTimeShort(auction.bidStartAt)}.`,
      });
      navigate(`/auctions/${auction.id}`);
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        if (error.details && typeof error.details === "object") {
          for (const [key, message] of Object.entries(
            error.details as Record<string, unknown>,
          )) {
            if (typeof message === "string") {
              form.setError(key as keyof CreateRfqInput, { message });
            }
          }
        }
        form.setError("root", { message: error.message });
      } else {
        form.setError("root", {
          message: "The auction could not be created. Try again.",
        });
      }
    },
  });

  const errors = form.formState.errors;
  const bidCloseAt = form.watch("bidCloseAt");
  const forcedCloseAt = form.watch("forcedCloseAt");
  const triggerWindowMinutes = Number(form.watch("triggerWindowMinutes")) || 0;
  const extensionMinutes = Number(form.watch("extensionMinutes")) || 0;
  const triggerOnBid = form.watch("triggerOnBid");
  const triggerOnAnyRankChange = form.watch("triggerOnAnyRankChange");
  const triggerOnL1Change = form.watch("triggerOnL1Change");
  const origin = form.watch("origin");
  const destination = form.watch("destination");
  const pickupDate = form.watch("pickupDate");
  const serviceType = form.watch("serviceType");
  const name = form.watch("name");
  const reference = form.watch("reference");

  const activeTriggers = [
    ...(triggerOnBid ? (["BID_RECEIVED"] as const) : []),
    ...(triggerOnAnyRankChange ? (["ANY_RANK_CHANGE"] as const) : []),
    ...(triggerOnL1Change ? (["L1_RANK_CHANGE"] as const) : []),
  ];

  const preview = useMemo(() => {
    const close = new Date(bidCloseAt);
    const forced = new Date(forcedCloseAt);
    const validTimes =
      !Number.isNaN(close.getTime()) &&
      !Number.isNaN(forced.getTime()) &&
      forced.getTime() > close.getTime();
    const headroomMinutes = validTimes
      ? Math.max(0, Math.round((forced.getTime() - close.getTime()) / 60_000))
      : 0;
    const extensions =
      extensionMinutes > 0
        ? Math.max(0, Math.floor(headroomMinutes / extensionMinutes))
        : 0;
    const windowOpensAt =
      triggerWindowMinutes > 0
        ? new Date(close.getTime() - triggerWindowMinutes * 60_000)
        : close;

    return {
      validTimes,
      close,
      forced,
      headroomMinutes,
      extensions,
      windowOpensAt,
    };
  }, [bidCloseAt, forcedCloseAt, extensionMinutes, triggerWindowMinutes]);

  const applyForcedCloseHelper = () => {
    const close = new Date(form.getValues("bidCloseAt"));
    if (Number.isNaN(close.getTime())) return;
    form.setValue(
      "forcedCloseAt",
      toLocalDateTimeInput(new Date(close.getTime() + 30 * 60_000)),
      { shouldValidate: true },
    );
  };

  const onSubmit = (values: CreateRfqInput) => {
    form.clearErrors("root");
    mutation.mutate({
      ...values,
      reference: values.reference.trim().toUpperCase(),
      bidStartAt: localDateTimeToIso(values.bidStartAt),
      bidCloseAt: localDateTimeToIso(values.bidCloseAt),
      forcedCloseAt: localDateTimeToIso(values.forcedCloseAt),
      triggerWindowMinutes: Number(values.triggerWindowMinutes),
      extensionMinutes: Number(values.extensionMinutes),
    });
  };

  const segmentCount = Math.min(preview.extensions, 10);

  return (
    <div className="shell page-enter pt-7 sm:pt-10">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-muted transition-colors hover:text-ink"
      >
        <ArrowLeftIcon className="size-3.5" />
        All auctions
      </Link>

      <header className="mt-5 max-w-[760px]">
        <p className="eyebrow">New RFQ · British auction</p>
        <h1 className="mt-3 font-serif text-[40px] leading-[1.0] tracking-[-0.015em] text-ink sm:text-[50px]">
          Open a reverse auction
        </h1>
        <p className="mt-3 text-pretty text-[13.5px] leading-[1.65] text-ink-soft">
          Set the timeline and the extension rules. Suppliers will compete by
          lowering their landed price while the clock is live.
        </p>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="panel px-5 py-7 sm:px-7 sm:py-8"
          noValidate
        >
          <FormSection
            index="01"
            title="Auction identity"
            description="What is being sourced, and how it will be referenced on the floor."
          >
            <div className="grid gap-4">
              <Field
                label="Auction name"
                htmlFor="auction-name"
                error={errors.name?.message}
                hint="A short internal title. Suppliers see this on the floor."
              >
                <input
                  id="auction-name"
                  type="text"
                  className="input"
                  placeholder="e.g. Q4 FMCG replenishment"
                  autoComplete="off"
                  {...form.register("name")}
                />
              </Field>

              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <Field
                  label="Reference ID"
                  htmlFor="auction-reference"
                  error={errors.reference?.message}
                >
                  <input
                    id="auction-reference"
                    type="text"
                    className="input font-mono text-[12.5px] uppercase tracking-[0.02em]"
                    autoComplete="off"
                    spellCheck={false}
                    {...form.register("reference")}
                  />
                </Field>
                <button
                  type="button"
                  onClick={() =>
                    form.setValue("reference", generateReference(), {
                      shouldValidate: true,
                    })
                  }
                  className="btn btn-secondary h-[42px]"
                >
                  <RefreshIcon className="size-3.5" />
                  Generate
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Origin"
                  htmlFor="auction-origin"
                  error={errors.origin?.message}
                >
                  <input
                    id="auction-origin"
                    type="text"
                    className="input"
                    placeholder="Mumbai"
                    autoComplete="off"
                    {...form.register("origin")}
                  />
                </Field>
                <Field
                  label="Destination"
                  htmlFor="auction-destination"
                  error={errors.destination?.message}
                >
                  <input
                    id="auction-destination"
                    type="text"
                    className="input"
                    placeholder="Delhi"
                    autoComplete="off"
                    {...form.register("destination")}
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Service type"
                  htmlFor="auction-service"
                  error={errors.serviceType?.message}
                >
                  <select
                    id="auction-service"
                    className="input appearance-none pr-8"
                    {...form.register("serviceType")}
                  >
                    {SERVICE_TYPES.map((service) => (
                      <option key={service} value={service}>
                        {SERVICE_TYPE_LABELS[service]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="Pickup date"
                  htmlFor="auction-pickup"
                  error={errors.pickupDate?.message}
                >
                  <input
                    id="auction-pickup"
                    type="date"
                    className="input"
                    {...form.register("pickupDate")}
                  />
                </Field>
              </div>
            </div>
          </FormSection>

          <FormSection
            index="02"
            title="Timeline"
            description="Bidding opens and closes on these times. The forced close is the absolute ceiling."
          >
            <div className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Bid start"
                  htmlFor="auction-start"
                  error={errors.bidStartAt?.message}
                >
                  <input
                    id="auction-start"
                    type="datetime-local"
                    step={60}
                    className="input"
                    {...form.register("bidStartAt")}
                  />
                </Field>
                <Field
                  label="Bid close"
                  htmlFor="auction-close"
                  error={errors.bidCloseAt?.message}
                >
                  <input
                    id="auction-close"
                    type="datetime-local"
                    step={60}
                    className="input"
                    {...form.register("bidCloseAt")}
                  />
                </Field>
              </div>

              <Field
                label="Forced bid close"
                htmlFor="auction-forced"
                error={errors.forcedCloseAt?.message}
              >
                <input
                  id="auction-forced"
                  type="datetime-local"
                  step={60}
                  className="input"
                  {...form.register("forcedCloseAt")}
                />
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="field-hint">
                    Must be later than bid close. No extension can ever pass it.
                  </p>
                  <button
                    type="button"
                    onClick={applyForcedCloseHelper}
                    className="btn btn-ghost btn-sm -my-1 px-1.5 font-medium"
                  >
                    Set to close + 30 min
                  </button>
                </div>
              </Field>

              <p className="flex items-start gap-2 border border-line bg-paper/50 px-3 py-2.5 text-[10.5px] leading-4 text-muted">
                <ClockIcon className="mt-0.5 size-3.5 shrink-0 text-moss" />
                Entered in your local timezone
                <span className="font-mono text-ink-soft">{timeZoneName()}</span>.
                Times are stored in UTC and shown back in your zone.
              </p>
            </div>
          </FormSection>

          <FormSection
            index="03"
            title="Extension behaviour"
            description="Only activity inside the trigger window can extend the auction, and only if a configured trigger fires."
          >
            <div className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Trigger window (X)"
                  htmlFor="auction-window"
                  error={errors.triggerWindowMinutes?.message}
                  hint="How many minutes before close the system watches for activity."
                >
                  <div className="relative">
                    <input
                      id="auction-window"
                      type="number"
                      min={1}
                      max={1440}
                      className="input pr-12 text-right mono"
                      {...form.register("triggerWindowMinutes", {
                        valueAsNumber: true,
                      })}
                      onFocus={(event) => event.currentTarget.select()}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10.5px] text-muted">
                      min
                    </span>
                  </div>
                </Field>
                <Field
                  label="Extension duration (Y)"
                  htmlFor="auction-extension"
                  error={errors.extensionMinutes?.message}
                  hint="Time added to the close each time a trigger fires."
                >
                  <div className="relative">
                    <input
                      id="auction-extension"
                      type="number"
                      min={1}
                      max={1440}
                      className="input pr-12 text-right mono"
                      {...form.register("extensionMinutes", {
                        valueAsNumber: true,
                      })}
                      onFocus={(event) => event.currentTarget.select()}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10.5px] text-muted">
                      min
                    </span>
                  </div>
                </Field>
              </div>

              <fieldset>
                <legend className="field-label">Extension triggers</legend>
                <div className="space-y-2">
                  {triggerOptions.map((option) => {
                    const checked = {
                      triggerOnBid,
                      triggerOnAnyRankChange,
                      triggerOnL1Change,
                    }[option.key];
                    return (
                      <label
                        key={option.key}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 border px-3 py-2.5 transition-colors",
                          checked
                            ? "border-forest/40 bg-[#f3f7ef]"
                            : "border-line bg-surface hover:border-line-strong",
                        )}
                      >
                        <input
                          type="checkbox"
                          className="trigger-check mt-0.5"
                          {...form.register(option.key)}
                        />
                        <span className="min-w-0">
                          <span className="block text-[12px] font-semibold text-ink">
                            {option.title}
                            <span className="ml-2 font-mono text-[8.5px] font-normal uppercase tracking-[0.06em] text-muted">
                              {TRIGGER_LABELS[option.type]}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-4 text-muted">
                            {option.description}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                {errors.triggerOnBid?.message && (
                  <p className="field-error" role="alert">
                    <AlertIcon className="mt-px size-3 shrink-0" />
                    {errors.triggerOnBid.message}
                  </p>
                )}
              </fieldset>

              <p className="flex items-start gap-2 border border-line bg-paper/50 px-3 py-2.5 text-[10.5px] leading-4 text-muted">
                <ShieldIcon className="mt-0.5 size-3.5 shrink-0 text-moss" />
                At least one trigger must be armed. Extensions are evaluated
                server-side at the instant a bid is accepted.
              </p>
            </div>
          </FormSection>

          {errors.root?.message && (
            <div
              className="mb-4 flex items-start gap-2 border border-[#e8cbc4] bg-rust-soft/70 px-3 py-2.5 text-[11.5px] leading-4 text-rust"
              role="alert"
            >
              <AlertIcon className="mt-0.5 size-3.5 shrink-0" />
              <span>{errors.root.message}</span>
            </div>
          )}

          <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-line pt-5 sm:flex-row sm:items-center">
            <Link to="/" className="btn btn-ghost justify-center">
              Cancel
            </Link>
            <div className="flex items-center gap-4">
              <span className="hidden text-[10px] text-muted sm:block">
                Times are server-validated.
              </span>
              <button
                type="submit"
                className="btn btn-primary px-5 py-2.5"
                disabled={mutation.isPending}
              >
                {mutation.isPending ? "Opening auction…" : "Create auction"}
                {!mutation.isPending && (
                  <ArrowRightIcon className="size-3.5" />
                )}
              </button>
            </div>
          </div>
        </form>

        <aside className="lg:sticky lg:top-24">
          <div className="clock-panel border-t-[3px] border-t-amber">
            <div className="relative z-10 p-5">
              <div className="flex items-center justify-between">
                <span className="eyebrow text-cream/60">Behaviour preview</span>
                <span className="border border-cream/20 px-1.5 py-[2px] font-mono text-[8px] uppercase tracking-[0.08em] text-cream/60">
                  Draft
                </span>
              </div>

              <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.1em] text-cream/60">
                {reference || "RFQ —"}
              </p>
              <h2 className="mt-1.5 font-serif text-[29px] leading-[1.03] text-cream">
                {name || "Untitled auction"}
              </h2>
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[11.5px] text-cream/60">
                {origin || "Origin"}
                <ArrowRightIcon className="size-3 text-cream/30" />
                {destination || "Destination"}
                <span className="text-cream/20">·</span>
                {SERVICE_TYPE_LABELS[serviceType]}
              </p>

              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-cream/10 pt-4">
                <div>
                  <p className="eyebrow text-[8.5px] text-cream/60">Bid close</p>
                  <p className="mono mt-1.5 text-[13px] text-cream">
                    {preview.validTimes ? formatTime(preview.close.toISOString()) : "—"}
                  </p>
                  <p className="mt-0.5 text-[9px] text-cream/60">
                    {preview.validTimes
                      ? formatDate(
                          `${preview.close.getFullYear()}-${String(preview.close.getMonth() + 1).padStart(2, "0")}-${String(preview.close.getDate()).padStart(2, "0")}`,
                        )
                      : "Set a close time"}
                  </p>
                </div>
                <div className="border-l border-cream/10 pl-4">
                  <p className="eyebrow text-[8.5px] text-cream/60">Forced close</p>
                  <p className="mono mt-1.5 text-[13px] text-cream">
                    {preview.validTimes ? formatTime(preview.forced.toISOString()) : "—"}
                  </p>
                  <p className="mt-0.5 text-[9px] text-cream/60">Hard ceiling</p>
                </div>
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between text-[9px] text-cream/60">
                  <span>Close</span>
                  <span>
                    {preview.extensions > 0
                      ? `${preview.extensions} × ${extensionMinutes}m possible`
                      : "No headroom"}
                  </span>
                  <span>Forced</span>
                </div>
                <div className="mt-1.5 flex h-2 gap-[2px]">
                  <span className="w-3 bg-cream/35" />
                  {Array.from({ length: segmentCount }).map((_, index) => (
                    <span
                      key={index}
                      className="flex-1 bg-amber"
                      style={{ opacity: 0.45 + (index / Math.max(segmentCount, 1)) * 0.55 }}
                    />
                  ))}
                  {preview.extensions > 10 && (
                    <span className="flex w-6 items-center justify-center border border-cream/20 font-mono text-[7px] text-cream/60">
                      +{preview.extensions - 10}
                    </span>
                  )}
                  {!preview.validTimes && (
                    <span className="flex-1 border border-cream/15" />
                  )}
                </div>
              </div>

              <p className="mt-4 text-[11px] leading-[1.6] text-cream/65">
                {!preview.validTimes ? (
                  "Set a bid close and a later forced close to preview the extension behaviour."
                ) : activeTriggers.length === 0 ? (
                  "No triggers are armed — this auction will close exactly at its bid close."
                ) : (
                  <>
                    A bid in the final{" "}
                    <span className="font-mono text-cream">
                      {triggerWindowMinutes} min
                    </span>{" "}
                    pushes the close by{" "}
                    <span className="font-mono text-cream">
                      +{extensionMinutes} min
                    </span>
                    , up to{" "}
                    <span className="font-mono text-cream">
                      {preview.extensions}
                    </span>{" "}
                    time{preview.extensions === 1 ? "" : "s"} before the hard stop.
                  </>
                )}
              </p>

              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-cream/10 pt-4">
                {activeTriggers.length === 0 ? (
                  <span className="flex items-center gap-1.5 text-[10px] text-[#e6b878]">
                    <InfoIcon className="size-3" />
                    Arm at least one trigger
                  </span>
                ) : (
                  activeTriggers.map((trigger) => (
                    <span
                      key={trigger}
                      className="inline-flex items-center gap-1 border border-cream/15 px-1.5 py-[3px] font-mono text-[8px] uppercase tracking-[0.05em] text-cream/70"
                    >
                      <CheckIcon className="size-2.5 text-[#e6b878]" />
                      {TRIGGER_LABELS[trigger]}
                    </span>
                  ))
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-cream/10 pt-3 text-[9.5px] text-cream/60">
                <span>
                  Pickup {pickupDate ? formatDate(pickupDate) : "not set"}
                </span>
                <span>Window {triggerWindowMinutes}m</span>
              </div>
            </div>
          </div>

          <p className="mt-3 flex items-start gap-2 px-1 text-[10px] leading-4 text-muted">
            <InfoIcon className="mt-0.5 size-3.5 shrink-0 text-moss" />
            New quotes must beat the supplier's own previous price. The forced
            close rejects every bid after the ceiling.
          </p>
        </aside>
      </div>
    </div>
  );
}
