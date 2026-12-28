"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import * as z from "zod";

import { transferFunds } from "@/lib/actions/transfer.actions";

import { BankDropdown } from "./BankDropdown";
import { Button } from "./ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./ui/form";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

const formSchema = z.object({
  name: z.string().min(4, "Transfer note is too short"),
  amount: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, "Enter an amount like 25000 or 25.50"),
  senderBank: z.string().min(1, "Choose the account the money leaves from"),
  receiverBank: z.string().min(1, "Choose the account the money goes to"),
});

/** Record a transfer between two of the user's own accounts. */
const PaymentTransferForm = ({ accounts }: PaymentTransferFormProps) => {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [transferError, setTransferError] = useState('');
  // One key per transfer attempt: a double click or a retry reuses it, so the
  // server never records the same transfer twice.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      amount: "",
      // The dropdowns show these accounts as selected, so the form starts with them too.
      senderBank: accounts[0]?.id || "",
      receiverBank: accounts[1]?.id || "",
    },
  });

  const submit = async (data: z.infer<typeof formSchema>) => {
    if (isLoading) return;
    setIsLoading(true);
    setTransferError('');

    try {
      const result = await transferFunds({
        idempotencyKey,
        name: data.name,
        amount: data.amount,
        senderBankId: data.senderBank,
        receiverBankId: data.receiverBank,
      });

      if (result.ok) {
        form.reset();
        setIdempotencyKey(crypto.randomUUID());
        // Show the source account's history, where the new transfer is listed.
        router.push(`/transaction-history?id=${data.senderBank}`);
        return;
      }
      setTransferError(result.error);
    } catch {
      setTransferError('The transfer could not be recorded. Please try again.');
    }

    setIsLoading(false);
  };

  const row = "grid gap-3 space-y-0 px-6 py-5 md:grid-cols-[260px_minmax(0,1fr)] md:gap-8";
  const label = "text-14 font-medium text-ink";
  const hint = "text-13 text-ink-3";

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)} className="card flex max-w-[880px] flex-col divide-y divide-line">
        <FormField
          control={form.control}
          name="senderBank"
          render={() => (
            <FormItem className={row}>
              <div className="flex flex-col gap-1">
                <FormLabel className={label}>From account</FormLabel>
                <FormDescription className={hint}>
                  The account the money leaves
                </FormDescription>
              </div>
              <div className="flex w-full flex-col gap-2">
                <FormControl>
                  <BankDropdown
                    accounts={accounts}
                    setValue={form.setValue}
                    fieldName="senderBank"
                    otherStyles="!w-full"
                  />
                </FormControl>
                <FormMessage className="form-message" />
              </div>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="receiverBank"
          render={() => (
            <FormItem className={row}>
              <div className="flex flex-col gap-1">
                <FormLabel className={label}>To account</FormLabel>
                <FormDescription className={hint}>
                  The account that receives it, in the same currency
                </FormDescription>
              </div>
              <div className="flex w-full flex-col gap-2">
                <FormControl>
                  <BankDropdown
                    accounts={accounts}
                    setValue={form.setValue}
                    fieldName="receiverBank"
                    initialId={accounts[1]?.id}
                    otherStyles="!w-full"
                  />
                </FormControl>
                <FormMessage className="form-message" />
              </div>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem className={row}>
              <div className="flex flex-col gap-1">
                <FormLabel className={label}>Transfer note</FormLabel>
                <FormDescription className={hint}>
                  What this transfer is for. It shows in both accounts&apos; history
                </FormDescription>
              </div>
              <div className="flex w-full flex-col gap-2">
                <FormControl>
                  <Textarea
                    placeholder="Float for the till"
                    className="input-class min-h-[88px] py-2"
                    {...field}
                  />
                </FormControl>
                <FormMessage className="form-message" />
              </div>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="amount"
          render={({ field }) => (
            <FormItem className={row}>
              <FormLabel className={`${label} md:pt-2.5`}>
                Amount
              </FormLabel>
              <div className="flex w-full flex-col gap-2">
                <FormControl>
                  <Input
                    inputMode="decimal"
                    placeholder="50000"
                    className="input-class figure max-w-[240px]"
                    {...field}
                  />
                </FormControl>
                <FormMessage className="form-message" />
              </div>
            </FormItem>
          )}
        />

        <div className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-end">
          {transferError && (
            <p className="notice flex-1 bg-negative-soft text-negative" role="alert">
              {transferError}
            </p>
          )}
          <Button type="submit" disabled={isLoading} className="btn-primary min-w-[160px]">
            {isLoading ? (
              <>
                <Loader2 size={16} className="mr-2 animate-spin" aria-hidden="true" /> Recording…
              </>
            ) : (
              "Record transfer"
            )}
          </Button>
        </div>
      </form>
    </Form>
  );
};

export default PaymentTransferForm;
