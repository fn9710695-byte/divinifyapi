import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PrayerTimes, Scholar, call, setToken } from './src/api';

type Tab = 'home' | 'scholars' | 'account';

const HYDERABAD = { lat: 17.385, lng: 78.4867 };

/** Islamic home: today's prayer times, Hijri date, sehri and iftar. */
function HomeScreen() {
  const [data, setData] = useState<PrayerTimes | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call<PrayerTimes>(`/prayer/times?lat=${HYDERABAD.lat}&lng=${HYDERABAD.lng}&school=HANAFI`)
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <Text style={s.muted}>Could not load prayer times: {error}</Text>;
  if (!data) return <ActivityIndicator />;

  return (
    <View>
      <Text style={s.h1}>Hyderabad</Text>
      <Text style={s.muted}>{data.hijri.text}</Text>
      <View style={s.prayerGrid}>
        {Object.entries(data.times).map(([name, time]) => (
          <View key={name} style={s.prayer}>
            <Text style={s.prayerName}>{name}</Text>
            <Text style={s.prayerTime}>{time}</Text>
          </View>
        ))}
      </View>
      <Text style={s.muted}>
        Sehri ends {data.ramadan.sehriEnds} · Iftar {data.ramadan.iftar}
      </Text>
    </View>
  );
}

/** Verified scholars, filtered to the user's city. */
function ScholarsScreen() {
  const [list, setList] = useState<Scholar[] | null>(null);

  useEffect(() => {
    call<Scholar[]>('/scholars?faith=ISLAM&city=Hyderabad').then(setList).catch(() => setList([]));
  }, []);

  if (!list) return <ActivityIndicator />;
  return (
    <FlatList
      data={list}
      keyExtractor={(x) => x.id}
      ListEmptyComponent={<Text style={s.muted}>No scholars yet.</Text>}
      renderItem={({ item }) => (
        <View style={s.card}>
          <Text style={s.cardTitle}>{item.displayName}</Text>
          <Text style={s.muted}>
            {item.roles.join(', ').toLowerCase()} · {item.school ?? ''} · {item.languages.join(', ')}
          </Text>
        </View>
      )}
    />
  );
}

/** Phone OTP sign-in. */
function AccountScreen() {
  const [phone, setPhone] = useState('+91');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function request() {
    try {
      const r = await call<{ devCode?: string }>('/auth/otp/request', { method: 'POST', body: { phone } });
      setSent(true);
      setMessage(r.devCode ? `Development code: ${r.devCode}` : 'Code sent by SMS');
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  async function verify() {
    try {
      const r = await call<{ accessToken: string }>('/auth/otp/verify', { method: 'POST', body: { phone, code } });
      setToken(r.accessToken);
      setSignedIn(true);
      setMessage(null);
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  if (signedIn) return <Text style={s.h1}>You are signed in</Text>;

  return (
    <View style={{ gap: 12 }}>
      <Text style={s.h1}>Sign in</Text>
      <TextInput style={s.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      {sent && (
        <TextInput style={s.input} value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="6-digit code" />
      )}
      <Pressable style={s.button} onPress={sent ? verify : request}>
        <Text style={s.buttonText}>{sent ? 'Verify' : 'Send code'}</Text>
      </Pressable>
      {message && <Text style={s.muted}>{message}</Text>}
    </View>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>('home');

  return (
    <SafeAreaView style={s.root}>
      <StatusBar style="auto" />
      <View style={s.body}>
        {tab === 'home' && <HomeScreen />}
        {tab === 'scholars' && <ScholarsScreen />}
        {tab === 'account' && <AccountScreen />}
      </View>
      <View style={s.tabs}>
        {(['home', 'scholars', 'account'] as Tab[]).map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} style={s.tab}>
            <Text style={[s.tabText, tab === t && s.tabActive]}>
              {t === 'home' ? 'Prayer' : t === 'scholars' ? 'Scholars' : 'Account'}
            </Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fbfbf9' },
  body: { flex: 1, padding: 20 },
  h1: { fontSize: 26, fontWeight: '700', color: '#1d2433' },
  muted: { color: '#5b6475', marginTop: 4 },
  prayerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 16 },
  prayer: { width: '30%', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#e3e6ec', backgroundColor: '#fff', alignItems: 'center' },
  prayerName: { color: '#5b6475', textTransform: 'capitalize' },
  prayerTime: { fontSize: 20, fontWeight: '600', marginTop: 4 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#e3e6ec', backgroundColor: '#fff', marginBottom: 10 },
  cardTitle: { fontSize: 16, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#e3e6ec', borderRadius: 8, padding: 12, fontSize: 16, backgroundColor: '#fff' },
  button: { backgroundColor: '#0f6e56', padding: 14, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderColor: '#e3e6ec', backgroundColor: '#fff' },
  tab: { flex: 1, padding: 14, alignItems: 'center' },
  tabText: { color: '#5b6475' },
  tabActive: { color: '#0f6e56', fontWeight: '700' },
});
