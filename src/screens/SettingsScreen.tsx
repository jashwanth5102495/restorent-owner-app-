import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Updates from 'expo-updates';
import { api, getApiBaseUrl, setApiBaseUrl } from '../config/api';
import { useAuth } from '../context/AuthContext';

type ChannelType = 'APP' | 'ALL' | 'WHATSAPP' | 'TELEGRAM' | 'BOTH';

export function SettingsScreen() {
  const { user, restaurant, refreshProfile, logout } = useAuth();
  const [enabled, setEnabled] = useState(true);
  const [channel, setChannel] = useState<ChannelType>('APP');

  const [shift1Enabled, setShift1Enabled] = useState(true);
  const [shift1StartTime, setShift1StartTime] = useState('10:00');
  const [shift1EndTime, setShift1EndTime] = useState('23:30');
  const [shift1SendTime, setShift1SendTime] = useState('23:30');

  const [shift2Enabled, setShift2Enabled] = useState(true);
  const [shift2StartTime, setShift2StartTime] = useState('23:31');
  const [shift2EndTime, setShift2EndTime] = useState('09:59');
  const [shift2SendTime, setShift2SendTime] = useState('10:00');

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<'SHIFT_1' | 'SHIFT_2' | null>(null);
  const [checkingOta, setCheckingOta] = useState(false);
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());

  useEffect(() => {
    const s = restaurant?.notificationSettings || {};
    setEnabled(s.enabled !== false);
    setChannel((s.notificationChannel as ChannelType) || 'APP');
    setShift1Enabled(s.shift1Enabled !== false);
    setShift1StartTime(s.shift1StartTime || '10:00');
    setShift1EndTime(s.shift1EndTime || '23:30');
    setShift1SendTime(s.shift1SendTime || s.scheduledTime || '23:30');
    setShift2Enabled(s.shift2Enabled !== false);
    setShift2StartTime(s.shift2StartTime || '23:31');
    setShift2EndTime(s.shift2EndTime || '09:59');
    setShift2SendTime(s.shift2SendTime || '10:00');
  }, [restaurant]);

  const handleSave = async () => {
    if (!restaurant?._id) return;
    setSaving(true);
    try {
      await api.put(`/restaurants/${restaurant._id}`, {
        notificationSettings: {
          enabled,
          notificationChannel: channel,
          scheduledTime: shift1SendTime.trim(),
          shift1Enabled,
          shift1StartTime: shift1StartTime.trim(),
          shift1EndTime: shift1EndTime.trim(),
          shift1SendTime: shift1SendTime.trim(),
          shift2Enabled,
          shift2StartTime: shift2StartTime.trim(),
          shift2EndTime: shift2EndTime.trim(),
          shift2SendTime: shift2SendTime.trim(),
        },
      });
      await refreshProfile();
      Alert.alert('Saved', 'Shift schedule & notification preferences updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (shift: 'SHIFT_1' | 'SHIFT_2') => {
    setTesting(shift);
    try {
      const res = await api.post('/notifications/owner/test-shift', { shift });
      Alert.alert('Test Sent', res.data?.message || 'Check the Alerts tab for your shift report.');
    } catch (err: any) {
      Alert.alert('Test Failed', err?.response?.data?.message || 'Could not send test alert.');
    } finally {
      setTesting(null);
    }
  };

  const handleSaveServerUrl = async () => {
    if (!serverUrl.trim()) return;
    const saved = await setApiBaseUrl(serverUrl.trim());
    setServerUrl(saved);
    Alert.alert('Updated', `Backend URL set to ${saved}`);
  };

  const handleCheckOtaUpdate = async () => {
    if (Platform.OS === 'web' || !Updates.isEnabled) {
      Alert.alert('OTA Ready', 'OTA updates are enabled in production APK builds.');
      return;
    }
    setCheckingOta(true);
    try {
      const check = await Updates.checkForUpdateAsync();
      if (check.isAvailable) {
        await Updates.fetchUpdateAsync();
        Alert.alert(
          'Update Downloaded',
          'A new OTA update is ready. Restart the app now to apply it?',
          [
            { text: 'Later', style: 'cancel' },
            { text: 'Restart Now', onPress: () => { void Updates.reloadAsync(); } },
          ]
        );
      } else {
        Alert.alert('Up to Date', 'You are already running the latest version.');
      }
    } catch (err: any) {
      Alert.alert('Up to Date', err?.message || 'No new OTA updates available right now.');
    } finally {
      setCheckingOta(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Account Card */}
      <View style={styles.card}>
        <View style={styles.profileRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(user?.name || user?.email || 'O').charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.ownerName}>{user?.name || 'Restaurant Owner'}</Text>
            <Text style={styles.ownerEmail}>{user?.email}</Text>
            <Text style={styles.restTag}>{restaurant?.name}</Text>
          </View>
        </View>
      </View>

      {/* Notification Schedule Card */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Scheduled Shift Notifications</Text>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchLabel}>Enable Automated Shift Reports</Text>
            <Text style={styles.switchSub}>Receive Shift 1 & Shift 2 sales updates automatically</Text>
          </View>
          <Switch value={enabled} onValueChange={setEnabled} trackColor={{ true: '#EA580C' }} />
        </View>

        <Text style={styles.subHeading}>Delivery Channel</Text>
        <View style={styles.channelGrid}>
          {[
            { id: 'APP', label: 'Owner App Only' },
            { id: 'ALL', label: 'App + WA + TG' },
            { id: 'WHATSAPP', label: 'WhatsApp' },
            { id: 'TELEGRAM', label: 'Telegram' },
            { id: 'BOTH', label: 'WA + TG' },
          ].map((c) => (
            <TouchableOpacity
              key={c.id}
              onPress={() => setChannel(c.id as ChannelType)}
              style={[styles.channelBtn, channel === c.id && styles.channelBtnActive]}
            >
              <Text style={[styles.channelText, channel === c.id && styles.channelTextActive]}>
                {c.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Shift 1 */}
        <View style={styles.shiftBox}>
          <View style={styles.switchRow}>
            <Text style={styles.shiftTitle}>Shift 1 (Day Shift)</Text>
            <Switch value={shift1Enabled} onValueChange={setShift1Enabled} trackColor={{ true: '#EA580C' }} />
          </View>
          <View style={styles.timeRow}>
            <View style={styles.timeCol}>
              <Text style={styles.timeLbl}>Start</Text>
              <TextInput style={styles.timeInput} value={shift1StartTime} onChangeText={setShift1StartTime} placeholder="10:00" />
            </View>
            <View style={styles.timeCol}>
              <Text style={styles.timeLbl}>End</Text>
              <TextInput style={styles.timeInput} value={shift1EndTime} onChangeText={setShift1EndTime} placeholder="23:30" />
            </View>
            <View style={styles.timeCol}>
              <Text style={styles.timeLbl}>Send At</Text>
              <TextInput style={styles.timeInput} value={shift1SendTime} onChangeText={setShift1SendTime} placeholder="23:30" />
            </View>
          </View>
        </View>

        {/* Shift 2 */}
        <View style={styles.shiftBox}>
          <View style={styles.switchRow}>
            <Text style={styles.shiftTitle}>Shift 2 (Overnight)</Text>
            <Switch value={shift2Enabled} onValueChange={setShift2Enabled} trackColor={{ true: '#EA580C' }} />
          </View>
          <View style={styles.timeRow}>
            <View style={styles.timeCol}>
              <Text style={styles.timeLbl}>Start</Text>
              <TextInput style={styles.timeInput} value={shift2StartTime} onChangeText={setShift2StartTime} placeholder="23:31" />
            </View>
            <View style={styles.timeCol}>
              <Text style={styles.timeLbl}>End</Text>
              <TextInput style={styles.timeInput} value={shift2EndTime} onChangeText={setShift2EndTime} placeholder="09:59" />
            </View>
            <View style={styles.timeCol}>
              <Text style={styles.timeLbl}>Send At</Text>
              <TextInput style={styles.timeInput} value={shift2SendTime} onChangeText={setShift2SendTime} placeholder="10:00" />
            </View>
          </View>
        </View>

        <TouchableOpacity
          onPress={handleSave}
          disabled={saving}
          style={[styles.saveBtn, saving && { opacity: 0.7 }]}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveBtnText}>Save Notification Schedule</Text>
          )}
        </TouchableOpacity>

        <View style={styles.testRow}>
          <TouchableOpacity
            onPress={() => handleTest('SHIFT_1')}
            disabled={testing !== null}
            style={styles.testBtn}
          >
            {testing === 'SHIFT_1' ? (
              <ActivityIndicator size="small" color="#EA580C" />
            ) : (
              <Text style={styles.testBtnText}>Test Shift 1 Alert</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handleTest('SHIFT_2')}
            disabled={testing !== null}
            style={styles.testBtn}
          >
            {testing === 'SHIFT_2' ? (
              <ActivityIndicator size="small" color="#EA580C" />
            ) : (
              <Text style={styles.testBtnText}>Test Shift 2 Alert</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* OTA Updates */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>App Version & OTA Updates</Text>
        <Text style={styles.switchSub}>
          Runtime Version: {Updates.runtimeVersion || '1.0.0'} • OTA: {Updates.isEnabled ? 'Enabled' : 'Embedded'}
        </Text>
        <TouchableOpacity
          onPress={handleCheckOtaUpdate}
          disabled={checkingOta}
          style={[styles.urlBtn, { marginTop: 10 }]}
        >
          {checkingOta ? (
            <ActivityIndicator size="small" color="#374151" />
          ) : (
            <Text style={styles.urlBtnText}>Check for App Update (OTA)</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Server URL */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Backend Server Connection</Text>
        <TextInput
          style={styles.urlInput}
          autoCapitalize="none"
          autoCorrect={false}
          value={serverUrl}
          onChangeText={setServerUrl}
        />
        <TouchableOpacity onPress={handleSaveServerUrl} style={styles.urlBtn}>
          <Text style={styles.urlBtnText}>Update Server URL</Text>
        </TouchableOpacity>
      </View>

      {/* Logout */}
      <TouchableOpacity onPress={logout} style={styles.logoutBtn}>
        <Ionicons name="log-out-outline" size={18} color="#DC2626" />
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#E5E7EB' },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#EA580C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  ownerName: { fontSize: 16, fontWeight: '800', color: '#111827' },
  ownerEmail: { fontSize: 12.5, color: '#6B7280' },
  restTag: { fontSize: 12, fontWeight: '700', color: '#EA580C', marginTop: 2 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#111827', marginBottom: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  switchLabel: { fontSize: 13.5, fontWeight: '700', color: '#111827' },
  switchSub: { fontSize: 11.5, color: '#6B7280', marginTop: 1 },
  subHeading: { fontSize: 12, fontWeight: '700', color: '#4B5563', marginTop: 14, marginBottom: 8 },
  channelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  channelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F9FAFB',
  },
  channelBtnActive: { borderColor: '#EA580C', backgroundColor: '#FFF7ED' },
  channelText: { fontSize: 12, fontWeight: '600', color: '#4B5563' },
  channelTextActive: { color: '#EA580C', fontWeight: '700' },
  shiftBox: { backgroundColor: '#F9FAFB', borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#E5E7EB' },
  shiftTitle: { fontSize: 13.5, fontWeight: '700', color: '#111827' },
  timeRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  timeCol: { flex: 1 },
  timeLbl: { fontSize: 11, color: '#6B7280', marginBottom: 4 },
  timeInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  saveBtn: {
    backgroundColor: '#EA580C',
    borderRadius: 12,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  testRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  testBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#FDBA74',
    backgroundColor: '#FFF7ED',
    borderRadius: 10,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testBtnText: { color: '#C2410C', fontSize: 12, fontWeight: '700' },
  urlInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 12.5,
    color: '#111827',
    backgroundColor: '#F9FAFB',
    marginBottom: 8,
  },
  urlBtn: {
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  urlBtnText: { color: '#374151', fontSize: 12.5, fontWeight: '700' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    height: 46,
  },
  logoutText: { color: '#DC2626', fontWeight: '700', fontSize: 14 },
});
