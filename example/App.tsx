import Clipboard from '@react-native-clipboard/clipboard';
import { useState } from 'react';
import { Button, Platform, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text } from 'react-native';
import { NetworkLens, configureNetworkLens } from 'react-native-api-watch';
import { createPost, getMissing, getPosts } from './src/api/dummyApis';

configureNetworkLens({
  enabled: true, // e.g. Config.API_MONITOR_ENABLED === 'true'
  copyToClipboard: (text) => Clipboard.setString(text),
});

export default function App() {
  const [result, setResult] = useState('Tap a button, then open the API button.');

  const run = (label: string, fn: () => Promise<unknown>) => async () => {
    setResult(`${label}: loading…`);
    try {
      const data = await fn();
      setResult(`${label}: ok\n${JSON.stringify(data, null, 2).slice(0, 400)}`);
    } catch (e) {
      setResult(`${label}: ${(e as Error).message}`);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={styles.pad}>
        <Text style={styles.title}>Network Lens example</Text>
        <Button title="GET /posts" onPress={run('GET /posts', getPosts)} />
        <Button title="POST /posts" onPress={run('POST /posts', createPost)} />
        <Button title="GET /posts/99999 (404)" onPress={run('GET 404', getMissing)} />
        <Text style={styles.result}>{result}</Text>
      </ScrollView>
      <NetworkLens />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#fff',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0,
  },
  pad: { padding: 20, gap: 12 },
  title: { fontSize: 20, fontWeight: '700' },
  result: { marginTop: 16, fontFamily: 'Courier', fontSize: 12 },
});
