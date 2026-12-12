import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createTransactionSchema, positiveMoneyString } from "@finance/validation";
import { addDays, today } from "@finance/domain";

import { AmountInput } from "../../src/components/AmountInput";
import { Button } from "../../src/components/Button";
import { Chip } from "../../src/components/Chip";
import { Field } from "../../src/components/Field";
import { RoundButton, Screen } from "../../src/components/Screen";
import { SegmentedControl } from "../../src/components/SegmentedControl";
import { formatDay } from "../../src/components/TransactionRow";
import { categoryStyle } from "../../src/components/categoryStyle";
import { useSettings } from "../../src/features/settings/queries";
import { showToast } from "../../src/components/Toast";
import { useAccounts } from "../../src/features/accounts/queries";
import { useCategories, useCreateTransaction } from "../../src/features/transactions/queries";
import { ApiRequestError } from "../../src/lib/api";
import { gutter, useTheme } from "../../src/theme/tokens";

type TxType = "EXPENSE" | "INCOME" | "TRANSFER";

const TYPES: readonly { value: TxType; label: string }[] = [
  { value: "EXPENSE", label: "Expense" },
  { value: "INCOME", label: "Income" },
  { value: "TRANSFER", label: "Transfer" },
];

/**
 * Quick add (v2 final): big amount on the phone's own decimal keyboard,
 * category chips, then account / date / merchant / note as one form group.
 * Everything has a sensible default, so a typical expense is: type a number,
 * pick a category, tap save.
 */
export default function NewTransactionScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const timezone = useSettings().data?.preferences.timezone || "Asia/Kolkata";
  const todayDate = today(timezone);

  const { data: accounts } = useAccounts();
  const [type, setType] = useState<TxType>("EXPENSE");
  const { data: categories } = useCategories(type === "TRANSFER" ? undefined : type);
  const createTransaction = useCreateTransaction();

  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  const [transferAmount, setTransferAmount] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [merchant, setMerchant] = useState("");
  const [notes, setNotes] = useState("");
  const [occurredOn, setOccurredOn] = useState<string>(todayDate);
  /** Which form row is open for picking (account, destination or date). */
  const [open, setOpen] = useState<"account" | "to" | "date" | null>(null);
  const [touched, setTouched] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Default to the user's default account, else the first one.
  useEffect(() => {
    if (!accountId && accounts?.length) {
      setAccountId((accounts.find((a) => a.isDefault) ?? accounts[0])!.id);
    }
  }, [accounts, accountId]);

  // A category from the wrong side of the ledger is rejected by the server,
  // so clear the selection whenever the type flips.
  useEffect(() => {
    setCategoryId(null);
  }, [type]);

  const source = accounts?.find((a) => a.id === accountId);
  const destination = accounts?.find((a) => a.id === toAccountId);
  const crossCurrency =
    type === "TRANSFER" && source && destination && source.currency !== destination.currency;

  const amountValidation = useMemo(() => {
    if (amount.trim() === "") return { state: "empty" as const };
    const result = positiveMoneyString.safeParse(amount.replace(/\.$/, ""));
    return result.success
      ? { state: "valid" as const }
      : {
          state: "invalid" as const,
          message: result.error.issues[0]?.message ?? "Invalid amount",
        };
  }, [amount]);

  const amountError =
    touched && amountValidation.state === "invalid" ? amountValidation.message : undefined;

  async function onSubmit() {
    setTouched(true);
    setFormError(null);

    const raw: Record<string, unknown> = {
      type,
      amount: amount.replace(/\.$/, ""),
      accountId,
      occurredOn,
      merchant: merchant.trim() === "" ? undefined : merchant.trim(),
      notes: notes.trim() === "" ? undefined : notes.trim(),
    };
    if (type === "TRANSFER") {
      raw.transferAccountId = toAccountId;
      if (crossCurrency && transferAmount.trim() !== "")
        raw.transferAmount = transferAmount.trim();
    } else if (categoryId) {
      raw.categoryId = categoryId;
    }

    const parsed = createTransactionSchema.safeParse(raw);
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "_form");
        errors[key] ??= issue.message;
      }
      setFieldErrors(errors);
      if (!errors.amount && Object.keys(errors).length > 0) {
        setFormError("Check the highlighted fields.");
      }
      return;
    }
    setFieldErrors({});

    try {
      await createTransaction.mutateAsync(parsed.data);
      showToast("Transaction saved");
      router.back();
    } catch (error) {
      if (error instanceof ApiRequestError) {
        if (error.fieldErrors) {
          setFieldErrors(
            Object.fromEntries(
              Object.entries(error.fieldErrors).map(([k, v]) => [k, v[0] ?? ""]),
            ),
          );
        }
        setFormError(error.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    }
  }

  const noAccounts = accounts?.length === 0;
  const dayLabel = (d: string) =>
    d === todayDate ? "Today" : d === addDays(todayDate, -1) ? "Yesterday" : formatDay(d);
  const saveLabel = type === "EXPENSE" ? "Save expense" : type === "INCOME" ? "Save income" : "Save transfer";

  return (
    <Screen
      footer={
        noAccounts ? null : (
          <Button
            label={saveLabel}
            onPress={onSubmit}
            loading={createTransaction.isPending}
            disabled={amountValidation.state !== "valid"}
          />
        )
      }
    >
      {/* iOS shows this as a sheet below the status bar; Android draws it full screen. */}
      <View style={{ height: 52, marginTop: Platform.OS === "ios" ? 0 : insets.top, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <RoundButton icon="close" label="Close" onPress={() => router.back()} />
        <Text accessibilityRole="header" style={{ color: theme.text, fontSize: 17, fontWeight: "600" }}>
          New transaction
        </Text>
        <View style={{ width: 44 }} />
      </View>

      <SegmentedControl label="Transaction type" options={TYPES} value={type} onChange={setType} />

      <AmountInput
        value={amount}
        onChange={setAmount}
        currency={source?.currency ?? "INR"}
        caption={source ? `${type === "INCOME" ? "into" : "from"} ${source.name} · ${dayLabel(occurredOn)}` : undefined}
        error={amountError}
      />

      {noAccounts ? (
        <View style={{ padding: 16, borderRadius: 22, backgroundColor: theme.surface, gap: 8 }}>
          <Text style={{ color: theme.text, fontSize: 16, fontWeight: "600" }}>Add an account first</Text>
          <Text style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19 }}>
            A transaction has to come from somewhere, so you need at least one account before you can
            record anything.
          </Text>
          <Button label="Add an account" onPress={() => router.replace("/accounts/new")} />
        </View>
      ) : (
        <>
          {type !== "TRANSFER" ? (
            <ChipRow label="Category" error={fieldErrors.categoryId}>
              {(categories ?? []).map((c) => (
                <CategoryChip
                  key={c.id}
                  name={c.name}
                  selected={c.id === categoryId}
                  onPress={() => setCategoryId(c.id === categoryId ? null : c.id)}
                />
              ))}
            </ChipRow>
          ) : null}

          <View style={[theme.card, { paddingHorizontal: 18 }]}>
            <FormRow
              icon="card-outline"
              label={type === "TRANSFER" ? "From" : "Account"}
              value={source?.name ?? "Choose"}
              onPress={() => setOpen(open === "account" ? null : "account")}
              expanded={open === "account"}
              error={fieldErrors.accountId}
            />
            {open === "account" ? (
              <ChipRow label="Account">
                {(accounts ?? []).map((a) => (
                  <Chip key={a.id} label={`${a.name} · ${a.currency}`} selected={a.id === accountId} onPress={() => { setAccountId(a.id); setOpen(null); }} />
                ))}
              </ChipRow>
            ) : null}

            {type === "TRANSFER" ? (
              <>
                <FormRow
                  icon="arrow-forward-circle-outline"
                  label="To"
                  value={destination?.name ?? "Choose"}
                  onPress={() => setOpen(open === "to" ? null : "to")}
                  expanded={open === "to"}
                  error={fieldErrors.transferAccountId}
                  divider
                />
                {open === "to" ? (
                  <ChipRow label="Destination account">
                    {(accounts ?? []).filter((a) => a.id !== accountId).map((a) => (
                      <Chip key={a.id} label={`${a.name} · ${a.currency}`} selected={a.id === toAccountId} onPress={() => { setToAccountId(a.id); setOpen(null); }} />
                    ))}
                  </ChipRow>
                ) : null}
              </>
            ) : null}

            <FormRow
              icon="calendar-outline"
              label="Date"
              value={occurredOn === todayDate ? `Today, ${formatDay(occurredOn).replace(/^\w+, /, "")}` : dayLabel(occurredOn)}
              onPress={() => setOpen(open === "date" ? null : "date")}
              expanded={open === "date"}
              divider
            />
            {open === "date" ? (
              <ChipRow label="Date">
                {Array.from({ length: 14 }, (_, i) => addDays(todayDate, -i) as string).map((d) => (
                  <Chip key={d} label={dayLabel(d)} selected={d === occurredOn} onPress={() => { setOccurredOn(d); setOpen(null); }} />
                ))}
              </ChipRow>
            ) : null}

            {type !== "TRANSFER" ? (
              <InputRow icon="bag-handle-outline" label="Merchant" value={merchant} onChange={setMerchant} placeholder="Where?" capitalize />
            ) : null}
            <InputRow icon="document-text-outline" label="Note" value={notes} onChange={setNotes} placeholder="Add a note" />
          </View>

          {crossCurrency ? (
            <Field
              label={`Amount received in ${destination?.currency}`}
              value={transferAmount}
              onChangeText={setTransferAmount}
              error={fieldErrors.transferAmount}
              hint="Different currencies, so enter what actually landed in the destination account."
              placeholder="0"
              keyboardType="decimal-pad"
              inputMode="decimal"
            />
          ) : null}

          {formError ? (
            <View style={{ padding: 14, borderRadius: 14, backgroundColor: theme.expenseSoft }}>
              <Text style={{ color: theme.expense, fontSize: 14 }}>{formError}</Text>
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

/** A horizontal row of chips that runs to the screen edge. */
function ChipRow({ label, error, children }: { label: string; error?: string | undefined; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 6, paddingBottom: 4 }}>
      <ScrollView
        horizontal
        accessibilityLabel={label}
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -gutter, flexGrow: 0 }}
        contentContainerStyle={{ gap: 8, paddingHorizontal: gutter, paddingVertical: 4 }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {error ? <Text style={{ color: theme.expense, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}

function CategoryChip({ name, selected, onPress }: { name: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  const { icon } = categoryStyle(name, theme);
  const color = selected ? theme.brandText : theme.text;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 999, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: selected ? theme.brandSoft : theme.fill }}
    >
      <Ionicons name={icon} size={16} color={color} />
      <Text style={{ color, fontSize: 14, fontWeight: "600" }}>{name}</Text>
    </Pressable>
  );
}

function FormRow({
  icon,
  label,
  value,
  onPress,
  expanded,
  error,
  divider = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  onPress: () => void;
  expanded: boolean;
  error?: string | undefined;
  divider?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityState={{ expanded }}
      accessibilityHint={error}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, borderTopWidth: divider ? 1 : 0, borderTopColor: theme.border }}
    >
      <Ionicons name={icon} size={20} color={theme.textMuted} />
      <Text style={{ flex: 1, color: error ? theme.expense : theme.textMuted, fontSize: 15, fontWeight: "500" }}>{label}</Text>
      <Text numberOfLines={1} style={{ color: theme.text, fontSize: 15, fontWeight: "500", maxWidth: "55%" }}>{value}</Text>
      <Ionicons name={expanded ? "chevron-up" : "chevron-forward"} size={16} color={theme.textMuted} />
    </Pressable>
  );
}

function InputRow({
  icon,
  label,
  value,
  onChange,
  placeholder,
  capitalize = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  capitalize?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, borderTopWidth: 1, borderTopColor: theme.border }}>
      <Ionicons name={icon} size={20} color={theme.textMuted} />
      <Text style={{ color: theme.textMuted, fontSize: 15, fontWeight: "500" }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={theme.textMuted}
        autoCapitalize={capitalize ? "words" : "sentences"}
        maxLength={label === "Note" ? 500 : 120}
        style={[{ flex: 1, textAlign: "right", color: theme.text, fontSize: 15, fontWeight: "500", paddingVertical: 12 }, Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null]}
      />
    </View>
  );
}
