import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { formatINR } from '@divinifyy/shared';
import { Booking, call, setToken } from './src/api';

/** What the scholar can do next, by booking status. */
const NEXT_ACTION: Record<string, { action: string; label: string; needsCode?: 'start' | 'end' } | undefined> = {
  PAID: { action: 'SCHOLAR_ACCEPT', label: 'Accept' },
  CONFIRMED: { action: 'SCHOLAR_EN_ROUTE', label: "I'm on my way" },
  EN_ROUTE: { action: 'START', label: 'Start (enter start code)', needsCode: 'start' },
  IN_PROGRESS: { action: 'COMPLETE', label: 'Finish (enter end code)', needsCode: 'end' },
};

function BookingCard({ booking, onChanged }: { booking: Booking; onChanged: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const next = NEXT_ACTION[booking.status];

  async function act() {
    if (!next) return;
    try {
      await call(`/bookings/${booking.id}/actions`, {
        method: 'POST',
        body: { action: next.action, ...(next.needsCode ? { code } : {}) },
      });
      setCode('');
      setError(null);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{new Date(booking.startsAt).toLocaleString('en-IN')}</Text>
      <Text style={s.muted}>
        {booking.status.replace(/_/g, ' ').toLowerCase()} · {formatINR(booking.amountPaise)}
      </Text>
      {booking.address && <Text style={s.muted}>{booking.address}</Text>}
      {next?.needsCode && (
        <TextInput
          style={s.input}
          value={code}
          onChangeText={setCode}
          keyboardType="number-pad"
          maxLength={4}
          placeholder={`${next.needsCode} code from the family`}
        />
      )}
      {next && (
        <Pressable style={s.button} onPress={act}>
          <Text style={s.buttonText}>{next.label}</Text>
        </Pressable>
      )}
      {error && <Text style={s.error}>{error}</Text>}
    </View>
  );
}

function BookingsScreen() {
  const [list, setList] = useState<Booking[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      setList(await call<Booking[]>('/bookings/scholar'));
    } catch {
      setList([]);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!list) return <ActivityIndicator />;
  return (
    <FlatList
      data={list}
      keyExtractor={(b) => b.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      ListHeaderComponent={<Text style={s.h1}>Your bookings</Text>}
      ListEmptyComponent={<Text style={s.muted}>No bookings yet.</Text>}
      renderItem={({ item }) => <BookingCard booking={item} onChanged={load} />}
    />
  );
}

function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [phone, setPhone] = useState('+91');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    try {
      if (!sent) {
        const r = await call<{ devCode?: string }>('/auth/otp/request', { method: 'POST', body: { phone } });
        setSent(true);
        setMessage(r.devCode ? `Development code: ${r.devCode}` : 'Code sent by SMS');
      } else {
        const r = await call<{ accessToken: string }>('/auth/otp/verify', { method: 'POST', body: { phone, code } });
        setToken(r.accessToken);
        onSignedIn();
      }
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <Text style={s.h1}>Divinifyy for Scholars</Text>
      <TextInput style={s.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      {sent && <TextInput style={s.input} value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="6-digit code" />}
      <Pressable style={s.button} onPress={submit}>
        <Text style={s.buttonText}>{sent ? 'Verify' : 'Send code'}</Text>
      </Pressable>
      {message && <Text style={s.muted}>{message}</Text>}
    </View>
  );
}

export default function App() {
  const [signedIn, setSignedIn] = useState(false);
  return (
    <SafeAreaView style={s.root}>
      <StatusBar style="auto" />
      <View style={s.body}>{signedIn ? <BookingsScreen /> : <SignIn onSignedIn={() => setSignedIn(true)} />}</View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fbfbf9' },
  body: { flex: 1, padding: 20 },
  h1: { fontSize: 24, fontWeight: '700', color: '#1d2433', marginBottom: 12 },
  muted: { color: '#5b6475', marginTop: 4 },
  error: { color: '#a32d2d', marginTop: 6 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#e3e6ec', backgroundColor: '#fff', marginBottom: 10, gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#e3e6ec', borderRadius: 8, padding: 12, fontSize: 16, backgroundColor: '#fff' },
  button: { backgroundColor: '#0f6e56', padding: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 15 },
});
