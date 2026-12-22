import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { LoginScreen } from './src/screens/LoginScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { ReportsScreen } from './src/screens/ReportsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

type TabKey = 'DASHBOARD' | 'ALERTS' | 'REPORTS' | 'SETTINGS';

function MainNavigator() {
  const { user, loading, unreadCount, pendingNotificationId } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('DASHBOARD');

  useEffect(() => {
    if (pendingNotificationId) {
      setActiveTab('ALERTS');
    }
  }, [pendingNotificationId]);

  useEffect(() => {
    if (Platform.OS === 'web' || !Updates.isEnabled) return;
    let cancelled = false;
    (async () => {
      try {
        const update = await Updates.checkForUpdateAsync();
        if (update.isAvailable && !cancelled) {
          await Updates.fetchUpdateAsync();
          if (!cancelled) {
            Alert.alert(
              'Update Ready',
              'A new app update has been downloaded. Restart now to apply it?',
              [
                { text: 'Later', style: 'cancel' },
                { text: 'Restart Now', onPress: () => { void Updates.reloadAsync(); } },
              ]
            );
          }
        }
      } catch {
        // Silent fallback to embedded bundle if offline or no OTA release published
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color="#EA580C" />
        <Text style={styles.splashText}>RestoPilot Owner</Text>
      </View>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.screenArea}>
        {activeTab === 'DASHBOARD' && (
          <DashboardScreen onOpenAlerts={() => setActiveTab('ALERTS')} />
        )}
        {activeTab === 'ALERTS' && <NotificationsScreen />}
        {activeTab === 'REPORTS' && <ReportsScreen />}
        {activeTab === 'SETTINGS' && <SettingsScreen />}
      </View>

      <View style={styles.tabBar}>
        {[
          { key: 'DASHBOARD' as TabKey, label: 'Dashboard', icon: 'stats-chart' as const, iconOutline: 'stats-chart-outline' as const },
          { key: 'ALERTS' as TabKey, label: 'Alerts', icon: 'notifications' as const, iconOutline: 'notifications-outline' as const, badge: unreadCount },
          { key: 'REPORTS' as TabKey, label: 'Reports', icon: 'document-text' as const, iconOutline: 'document-text-outline' as const },
          { key: 'SETTINGS' as TabKey, label: 'Settings', icon: 'settings' as const, iconOutline: 'settings-outline' as const },
        ].map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={styles.tabBtn}
            >
              <View>
                <Ionicons
                  name={active ? tab.icon : tab.iconOutline}
                  size={22}
                  color={active ? '#EA580C' : '#6B7280'}
                />
                {tab.badge && tab.badge > 0 ? (
                  <View style={styles.tabBadge}>
                    <Text style={styles.tabBadgeText}>{tab.badge > 9 ? '9+' : tab.badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <MainNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFF7ED' },
  splashText: { marginTop: 12, fontSize: 16, fontWeight: '700', color: '#EA580C' },
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  screenArea: { flex: 1, backgroundColor: '#F8FAFC' },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingVertical: 8,
  },
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontSize: 11, fontWeight: '600', color: '#6B7280' },
  tabLabelActive: { color: '#EA580C', fontWeight: '700' },
  tabBadge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: '#DC2626',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  tabBadgeText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' },
});
