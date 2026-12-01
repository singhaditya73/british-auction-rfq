import { z } from "zod";
import { SERVICE_TYPES } from "./constants";

const isoDateTime = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid date and time");

const pickupDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid pickup date")
  .refine(
    (value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)),
    "Enter a valid pickup date",
  );

const reference = z
  .string()
  .trim()
  .min(3, "Reference must be at least 3 characters")
  .max(32, "Reference must be 32 characters or fewer")
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/,
    "Use letters, numbers, dots, dashes or underscores",
  );

export const createRfqSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "Give the auction a descriptive name")
      .max(140, "Name is too long"),
    reference,
    origin: z.string().trim().min(2, "Enter the origin city").max(60),
    destination: z.string().trim().min(2, "Enter the destination city").max(60),
    serviceType: z.enum(SERVICE_TYPES, { message: "Choose a service type" }),
    pickupDate,
    bidStartAt: isoDateTime,
    bidCloseAt: isoDateTime,
    forcedCloseAt: isoDateTime,
    triggerWindowMinutes: z
      .number({ message: "Enter the trigger window" })
      .int("Use whole minutes")
      .min(1, "Minimum 1 minute")
      .max(1440, "Maximum 1440 minutes"),
    extensionMinutes: z
      .number({ message: "Enter the extension duration" })
      .int("Use whole minutes")
      .min(1, "Minimum 1 minute")
      .max(1440, "Maximum 1440 minutes"),
    triggerOnBid: z.boolean(),
    triggerOnAnyRankChange: z.boolean(),
    triggerOnL1Change: z.boolean(),
  })
  .superRefine((value, ctx) => {
    const start = Date.parse(value.bidStartAt);
    const close = Date.parse(value.bidCloseAt);
    const forced = Date.parse(value.forcedCloseAt);

    if (!Number.isNaN(start) && !Number.isNaN(close) && close <= start) {
      ctx.addIssue({
        code: "custom",
        path: ["bidCloseAt"],
        message: "Bid close must be after the bid start",
      });
    }

    if (!Number.isNaN(close) && !Number.isNaN(forced) && forced <= close) {
      ctx.addIssue({
        code: "custom",
        path: ["forcedCloseAt"],
        message: "Forced close must be later than bid close",
      });
    }

    if (
      !value.triggerOnBid &&
      !value.triggerOnAnyRankChange &&
      !value.triggerOnL1Change
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["triggerOnBid"],
        message: "Enable at least one extension trigger",
      });
    }
  });

export const placeBidSchema = z.object({
  supplierId: z.string().uuid("Choose a supplier"),
  freightCharges: z
    .number({ message: "Enter freight charges" })
    .min(0, "Charges cannot be negative")
    .max(100_000_000),
  originCharges: z
    .number({ message: "Enter origin charges" })
    .min(0, "Charges cannot be negative")
    .max(100_000_000),
  destinationCharges: z
    .number({ message: "Enter destination charges" })
    .min(0, "Charges cannot be negative")
    .max(100_000_000),
  transitDays: z
    .number({ message: "Enter transit time" })
    .int("Use whole days")
    .min(1, "Minimum 1 day")
    .max(60, "Maximum 60 days"),
  validityDays: z
    .number({ message: "Enter quote validity" })
    .int("Use whole days")
    .min(1, "Minimum 1 day")
    .max(365, "Maximum 365 days"),
  notes: z.string().trim().max(500, "Keep notes under 500 characters").optional(),
}).superRefine((value, ctx) => {
  const total =
    value.freightCharges + value.originCharges + value.destinationCharges;
  if (total <= 0) {
    ctx.addIssue({
      code: "custom",
      path: ["freightCharges"],
      message: "The total quote must be greater than zero",
    });
  }
});

export type CreateRfqInput = z.infer<typeof createRfqSchema>;
export type PlaceBidInput = z.infer<typeof placeBidSchema>;
