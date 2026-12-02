import { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { buildCurl } from '../core/curl';
import { clearApiCalls, getCopyToClipboard, isNetworkLensEnabled } from '../core/store';
import { ApiCall } from '../core/types';
import { useNetworkCalls } from './useNetworkCalls';

type Filter = 'ALL' | 'ERROR' | 'PENDING';
const FILTERS: Filter[] = ['ALL', 'ERROR', 'PENDING'];

const COLORS = {
  success: '#2e7d32',
  error: '#c62828',
  pending: '#f9a825',
  cached: '#1565c0',
  border: '#e0e0e0',
  muted: '#757575',
  text: '#212121',
  code: '#f5f5f5',
};

const pretty = (v: unknown): string => {
  if (v === undefined) return '—';
  if (typeof v === 'string') return v;
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
};

function Section({ title, value }: { title: string; value: unknown }) {
  const copy = getCopyToClipboard();
  const text = pretty(value);
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {copy && value !== undefined ? (
          <Pressable onPress={() => copy(text)} hitSlop={8}>
            <Text style={styles.link}>Copy</Text>
          </Pressable>
        ) : null}
      </View>
      <Text selectable style={styles.code}>
        {text}
      </Text>
    </View>
  );
}

function Detail({ call, onBack }: { call: ApiCall; onBack: () => void }) {
  const copy = getCopyToClipboard();
  const share = () => {
    const text = [
      `${call.method} ${call.url}`,
      `Status: ${call.status}${call.statusCode ? ' (' + call.statusCode + ')' : ''}`,
      `Request headers: ${pretty(call.requestHeaders)}`,
      `Request body: ${pretty(call.requestBody)}`,
      `Response headers: ${pretty(call.responseHeaders)}`,
      `Response body: ${pretty(call.responseBody)}`,
      call.error ? `Error: ${call.error}` : '',
    ].join('\n\n');
    Share.share({ message: text });
  };
  return (
    <View style={styles.flex}>
      <View style={styles.bar}>
        <Pressable onPress={onBack} hitSlop={8}>
          <Text style={styles.link}>‹ Back</Text>
        </Pressable>
        <View style={styles.row}>
          {copy ? (
            <Pressable onPress={() => copy(buildCurl(call))} hitSlop={8}>
              <Text style={styles.link}>Copy cURL</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={share} hitSlop={8}>
            <Text style={[styles.link, styles.gap]}>Share</Text>
          </Pressable>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.pad}>
        <Text style={styles.method}>{call.method}</Text>
        <Text selectable style={styles.url}>
          {call.url}
        </Text>
        <Text style={[styles.badge, { color: COLORS[call.status] }]}>
          {call.status.toUpperCase()}
          {call.statusCode ? `  ${call.statusCode}` : ''}
          {call.durationMs !== undefined ? `  ${call.durationMs} ms` : ''}
          {call.encrypted ? '  (encrypted on wire)' : ''}
        </Text>
        {call.error ? <Text style={styles.errorText}>{call.error}</Text> : null}
        <Section title="Request headers" value={call.requestHeaders} />
        <Section title="Request body" value={call.requestBody} />
        <Section title="Response headers" value={call.responseHeaders} />
        <Section title="Response body" value={call.responseBody} />
      </ScrollView>
    </View>
  );
}

export interface NetworkLensPanelProps {
  visible: boolean;
  onClose: () => void;
}

/** Full-screen inspector. Render it yourself, or use <NetworkLens /> which adds a floating button. */
export function NetworkLensPanel({ visible, onClose }: NetworkLensPanelProps) {
  const calls = useNetworkCalls();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return calls.filter((c) => {
      if (filter === 'ERROR' && c.status !== 'error') return false;
      if (filter === 'PENDING' && c.status !== 'pending') return false;
      if (!q) return true;
      return (
        c.url.toLowerCase().includes(q) ||
        c.method.toLowerCase().includes(q) ||
        String(c.statusCode ?? '').includes(q)
      );
    });
  }, [calls, query, filter]);

  if (!isNetworkLensEnabled()) return null;
  const selected = selectedId ? calls.find((c) => c.id === selectedId) : undefined;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={selected ? () => setSelectedId(null) : onClose}
    >
      <SafeAreaView style={styles.root}>
        {selected ? (
          <Detail call={selected} onBack={() => setSelectedId(null)} />
        ) : (
          <View style={styles.flex}>
            <View style={styles.bar}>
              <Text style={styles.title}>Network Lens ({calls.length})</Text>
              <View style={styles.row}>
                <Pressable onPress={clearApiCalls} hitSlop={8}>
                  <Text style={styles.link}>Clear</Text>
                </Pressable>
                <Pressable onPress={onClose} hitSlop={8}>
                  <Text style={[styles.link, styles.gap]}>Close</Text>
                </Pressable>
              </View>
            </View>
            <TextInput
              style={styles.search}
              placeholder="Search URL, method or status code"
              placeholderTextColor={COLORS.muted}
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <View style={styles.chips}>
              {FILTERS.map((f) => (
                <Pressable
                  key={f}
                  onPress={() => setFilter(f)}
                  style={[styles.chip, filter === f && styles.chipOn]}
                >
                  <Text style={[styles.chipText, filter === f && styles.chipTextOn]}>{f}</Text>
                </Pressable>
              ))}
            </View>
            <FlatList
              data={shown}
              keyExtractor={(c) => c.id}
              ListEmptyComponent={<Text style={styles.empty}>No calls recorded.</Text>}
              renderItem={({ item }) => (
                <Pressable style={styles.item} onPress={() => setSelectedId(item.id)}>
                  <View style={[styles.dot, { backgroundColor: COLORS[item.status] }]} />
                  <View style={styles.flex}>
                    <Text numberOfLines={1} style={styles.itemUrl}>
                      {item.method} {item.url}
                    </Text>
                    <Text style={styles.itemMeta}>
                      {item.status}
                      {item.statusCode ? ` · ${item.statusCode}` : ''}
                      {item.durationMs !== undefined ? ` · ${item.durationMs} ms` : ''}
                    </Text>
                  </View>
                </Pressable>
              )}
            />
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#fff',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0,
  },
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
  gap: { marginLeft: 16 },
  pad: { padding: 16 },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  title: { fontSize: 17, fontWeight: '600', color: COLORS.text },
  link: { fontSize: 15, color: '#1565c0' },
  search: {
    margin: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    color: COLORS.text,
  },
  chips: { flexDirection: 'row', paddingHorizontal: 12, paddingBottom: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  chipOn: { backgroundColor: '#212121', borderColor: '#212121' },
  chipText: { fontSize: 12, color: COLORS.text },
  chipTextOn: { color: '#fff' },
  empty: { textAlign: 'center', color: COLORS.muted, marginTop: 32 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 10 },
  itemUrl: { fontSize: 13, color: COLORS.text },
  itemMeta: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  method: { fontSize: 12, fontWeight: '700', color: COLORS.muted },
  url: { fontSize: 14, color: COLORS.text, marginVertical: 4 },
  badge: { fontSize: 13, fontWeight: '600', marginBottom: 8 },
  errorText: { color: COLORS.error, marginBottom: 8 },
  section: { marginTop: 12 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  sectionTitle: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  code: {
    fontFamily: 'Courier',
    fontSize: 11,
    backgroundColor: COLORS.code,
    padding: 8,
    borderRadius: 6,
    color: COLORS.text,
  },
});
