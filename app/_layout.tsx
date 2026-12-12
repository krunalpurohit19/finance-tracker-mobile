import "../global.css";

import { useEffect } from "react";
import { ActivityIndicator, View, useColorScheme } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { ToastHost } from "../src/components/Toast";
import { useSession } from "../src/lib/auth-client";
import { useTheme } from "../src/theme/tokens";

/**
 * The auth gate.
 *
 * Redirects in an effect rather than rendering a <Redirect>, so navigation
 * only happens once the router has mounted and the session has actually
 * resolved — redirecting on an unresolved session would bounce a signed-in
 * user to the sign-in screen on every cold start.
 */
function useAuthGate(isPending: boolean, isSignedIn: boolean) {
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isPending) return;

    const inAuthGroup = segments[0] === "(auth)";

    if (!isSignedIn && !inAuthGroup) {
      router.replace("/(auth)/sign-in");
    } else if (isSignedIn && inAuthGroup) {
      router.replace("/(tabs)");
    }
  }, [isPending, isSignedIn, segments, router]);
}

/**
 * One client for the app's lifetime. Financial data must not go stale
 * silently, so queries refetch on reconnect and when a screen regains focus,
 * but a short staleTime keeps rapid navigation from re-fetching constantly.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnReconnect: true,
    },
  },
});

function RootLayoutNav() {
  const theme = useTheme();
  const { data: session, isPending } = useSession();

  useAuthGate(isPending, Boolean(session));

  return (
    <SafeAreaProvider>
      <StatusBar style={theme.scheme === "dark" ? "light" : "dark"} />

      {isPending ? (
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.background,
          }}
        >
          <ActivityIndicator color={theme.brandText} />
        </View>
      ) : (
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: theme.background },
            headerTintColor: theme.text,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: theme.background },
          }}
        >
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="accounts" options={{ headerShown: false }} />
          <Stack.Screen name="budgets" options={{ headerShown: false }} />
          <Stack.Screen name="categories" options={{ headerShown: false }} />
          <Stack.Screen name="net-worth" options={{ headerShown: false }} />
          <Stack.Screen name="recurring" options={{ headerShown: false }} />
          <Stack.Screen name="savings" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ headerShown: false }} />
          <Stack.Screen
            name="transaction/new"
            options={{
              presentation: "modal",
              title: "New transaction",
              // Draws its own V2 nav (× and centred title).
              headerShown: false,
            }}
          />
        </Stack>
      )}
      <ToastHost />
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <RootLayoutNav />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
