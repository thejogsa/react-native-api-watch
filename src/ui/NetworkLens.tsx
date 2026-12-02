import { useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View } from 'react-native';
import { isNetworkLensEnabled } from '../core/store';
import { NetworkLensPanel } from './NetworkLensPanel';
import { useNetworkCalls } from './useNetworkCalls';

/**
 * Draggable floating button with call/pending/error badges. Tap to open the inspector.
 * Mount once near the root of your app. Renders null when the lens is disabled.
 */
export function NetworkLens() {
  const calls = useNetworkCalls();
  const [open, setOpen] = useState(false);
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
      onPanResponderGrant: () => {
        pan.extractOffset();
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: (_, g) => {
        pan.flattenOffset();
        if (Math.abs(g.dx) < 4 && Math.abs(g.dy) < 4) setOpen(true);
      },
    }),
  ).current;

  if (!isNetworkLensEnabled()) return null;

  const pending = calls.filter((c) => c.status === 'pending').length;
  const errors = calls.filter((c) => c.status === 'error').length;

  return (
    <>
      <Animated.View
        style={[styles.fab, { transform: pan.getTranslateTransform() }]}
        {...responder.panHandlers}
      >
        <Text style={styles.fabText}>API</Text>
        <Text style={styles.count}>{calls.length}</Text>
        <View style={styles.badges}>
          {pending > 0 ? (
            <View style={[styles.badge, styles.pending]}>
              <Text style={styles.badgeText}>{pending}</Text>
            </View>
          ) : null}
          {errors > 0 ? (
            <View style={[styles.badge, styles.error]}>
              <Text style={styles.badgeText}>{errors}</Text>
            </View>
          ) : null}
        </View>
      </Animated.View>
      <NetworkLensPanel visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 120,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#212121',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  fabText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  count: { color: '#bdbdbd', fontSize: 10 },
  badges: { position: 'absolute', top: -4, right: -4, flexDirection: 'row' },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    marginLeft: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pending: { backgroundColor: '#f9a825' },
  error: { backgroundColor: '#c62828' },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
});
