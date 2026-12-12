import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, type TextInputProps } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signInSchema } from "@finance/validation";

import { Button } from "../../src/components/Button";
import { signIn } from "../../src/lib/auth-client";
import { gutter, type as typeScale, useTheme } from "../../src/theme/tokens";

export default function SignInScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit() {
    setFormError(null);

    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "_form");
        errors[key] ??= issue.message;
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);

    const { error } = await signIn.email({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    setSubmitting(false);

    if (error) {
      // Deliberately does not distinguish "no such account" from "wrong
      // password" — that difference lets someone enumerate who has an account.
      setFormError("That email and password don't match. Please try again.");
      return;
    }

    router.replace("/(tabs)");
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: theme.background }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          gap: 16,
          paddingHorizontal: gutter,
          paddingTop: insets.top + 44,
          paddingBottom: Math.max(insets.bottom, 16) + 8,
        }}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ width: 64, height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: theme.brand }}
        >
          <Ionicons name="wallet" size={30} color={theme.onBrand} />
        </View>

        <View style={{ gap: 6 }}>
          {/* No name here: signing out clears the stored user, so there's no one to greet by name. */}
          <Text accessibilityRole="header" style={[typeScale.largeTitle, { color: theme.text }]}>
            Welcome back
          </Text>
          <Text style={[typeScale.body, { color: theme.textMuted }]}>Your money, at a glance.</Text>
        </View>

        <InputField
          label="Email"
          icon="mail-outline"
          value={email}
          onChangeText={setEmail}
          error={fieldErrors.email}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          autoCorrect={false}
        />

        <View>
          <InputField
            label="Password"
            icon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            error={fieldErrors.password}
            placeholder="Your password"
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            onSubmitEditing={onSubmit}
            returnKeyType="go"
            trailing={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                onPress={() => setShowPassword((v) => !v)}
                style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: -10 }}
              >
                <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color={theme.textMuted} />
              </Pressable>
            }
          />
          <Pressable
            onPress={() => router.push("/(auth)/forgot-password")}
            accessibilityRole="link"
            hitSlop={8}
            style={{ alignSelf: "flex-end", minHeight: 44, justifyContent: "center" }}
          >
            <Text style={{ color: theme.brandText, fontSize: 15, fontWeight: "600" }}>Forgot password?</Text>
          </Pressable>
        </View>

        {formError ? (
          <View accessibilityLiveRegion="polite" style={{ padding: 14, borderRadius: 14, backgroundColor: theme.expenseSoft }}>
            <Text style={{ color: theme.expense, fontSize: 14 }}>{formError}</Text>
          </View>
        ) : null}

        <View style={{ marginTop: "auto", gap: 12, paddingTop: 8 }}>
          <Button label="Sign in" onPress={onSubmit} loading={submitting} />
          <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center" }}>
            <Text style={[typeScale.footnote, { color: theme.textMuted }]}>New here? </Text>
            <Pressable
              accessibilityRole="link"
              disabled={submitting}
              onPress={() => router.replace("/(auth)/sign-up")}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <Text style={[typeScale.footnote, { color: theme.brandText, fontWeight: "600" }]}>Create an account</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: "row", gap: 6, justifyContent: "center", alignItems: "center" }}>
            <Ionicons name="lock-closed-outline" size={14} color={theme.textMuted} />
            <Text style={[typeScale.footnote, { color: theme.textMuted }]}>
              Bank-grade encryption · we never see your bank password
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Raised 54pt field with a leading icon and an uppercase label (v2 sign-in). */
function InputField({
  label,
  icon,
  error,
  trailing,
  ...inputProps
}: TextInputProps & {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  error?: string | undefined;
  trailing?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[typeScale.label, { color: theme.textMuted, marginLeft: 4 }]}>{label}</Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          minHeight: 54,
          paddingHorizontal: 16,
          borderRadius: 14,
          backgroundColor: theme.surfaceElevated,
          borderWidth: 1,
          borderColor: error ? theme.expense : "transparent",
        }}
      >
        <Ionicons name={icon} size={20} color={theme.textMuted} />
        <TextInput
          accessibilityLabel={label}
          // Errors are announced, not just coloured.
          accessibilityHint={error}
          placeholderTextColor={theme.textMuted}
          style={{ flex: 1, fontSize: 17, color: theme.text, paddingVertical: 14 }}
          {...inputProps}
        />
        {trailing}
      </View>
      {error ? <Text style={[typeScale.footnote, { color: theme.expense, marginLeft: 4 }]}>{error}</Text> : null}
    </View>
  );
}
