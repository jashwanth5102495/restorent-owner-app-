import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../config/api';
import { useAuth } from '../context/AuthContext';

export function NotificationsScreen() {
  const {
    restaurant,
    setUnreadCount,
    pendingNotificationId,
    clearPendingNotificationId,
  } = useAuth();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<any | null>(null);

  const fetchNotifications = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get('/notifications/owner/list?limit=50');
      const list = res.data?.data?.notifications || [];
      setNotifications(list);
      setUnreadCount(res.data?.data?.unreadCount || 0);

      if (pendingNotificationId) {
        const match = list.find((n: any) => n._id === pendingNotificationId);
        if (match) {
          setSelected(match);
          if (!match.isRead) {
            api.post(`/notifications/owner/read/${match._id}`).catch(() => {});
          }
        }
        clearPendingNotificationId();
      }
    } catch (err) {
      console.error('Failed fetching notifications:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pendingNotificationId, clearPendingNotificationId, setUnreadCount]);

  useEffect(() => {
    fetchNotifications();
  }, [restaurant?._id, fetchNotifications]);

  const openNotification = async (item: any) => {
    setSelected(item);
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      api.post(`/notifications/owner/read/${item._id}`).catch(() => {});
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await api.post('/notifications/owner/read-all').catch(() => {});
  };

  if (loading && notifications.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#EA580C" />
        <Text style={styles.loadingText}>Loading shift updates...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.pageTitle}>Shift Reports & Alerts</Text>
          <Text style={styles.pageSub}>Same scheduled shift updates delivered here on time</Text>
        </View>
        {notifications.some((n) => !n.isRead) && (
          <TouchableOpacity onPress={handleMarkAllRead} style={styles.markAllBtn}>
            <Text style={styles.markAllText}>Mark all read</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchNotifications(true)} colors={['#EA580C']} />}
      >
        {notifications.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="notifications-off-outline" size={44} color="#D1D5DB" />
            <Text style={styles.emptyTitle}>No shift alerts yet</Text>
            <Text style={styles.emptySub}>
              Scheduled Shift 1 and Shift 2 reports will appear here automatically at your configured send times.
            </Text>
          </View>
        ) : (
          notifications.map((item) => (
            <TouchableOpacity
              key={item._id}
              onPress={() => openNotification(item)}
              style={[styles.card, !item.isRead && styles.cardUnread]}
            >
              <View style={styles.cardHeader}>
                <View style={styles.shiftPill}>
                  <Text style={styles.shiftPillText}>
                    {item.shiftKey === 'SHIFT_2' ? 'SHIFT 2' : item.shiftKey === 'SHIFT_1' ? 'SHIFT 1' : 'REPORT'}
                  </Text>
                </View>
                <Text style={styles.timeText}>
                  {new Date(item.createdAt).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                  })}
                </Text>
              </View>

              <View style={styles.titleRow}>
                {!item.isRead && <View style={styles.unreadDot} />}
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {item.title}
                </Text>
              </View>

              <Text style={styles.cardSummary}>{item.shortSummary}</Text>

              <View style={styles.tapHintRow}>
                <Text style={styles.tapHint}>Tap to view complete report</Text>
                <Ionicons name="chevron-forward" size={16} color="#EA580C" />
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* Full Shift Report Modal */}
      <Modal visible={Boolean(selected)} animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle} numberOfLines={1}>
              {selected?.title || 'Shift Report'}
            </Text>
            <TouchableOpacity onPress={() => setSelected(null)} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#111827" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody}>
            {selected?.reportData?.sales && (
              <View style={styles.metricsCard}>
                <Text style={styles.metricsHeading}>Sales Snapshot</Text>
                <View style={styles.metricsRow}>
                  <View style={styles.metricCell}>
                    <Text style={styles.metricLbl}>Total Paid</Text>
                    <Text style={styles.metricVal}>₹{Number(selected.reportData.sales.total || 0).toFixed(2)}</Text>
                  </View>
                  <View style={styles.metricCell}>
                    <Text style={styles.metricLbl}>Cash</Text>
                    <Text style={styles.metricVal}>₹{Number(selected.reportData.sales.cash || 0).toFixed(2)}</Text>
                  </View>
                  <View style={styles.metricCell}>
                    <Text style={styles.metricLbl}>UPI</Text>
                    <Text style={styles.metricVal}>₹{Number(selected.reportData.sales.upi || 0).toFixed(2)}</Text>
                  </View>
                </View>
              </View>
            )}

            <View style={styles.rawMessageBox}>
              <Text style={styles.rawMessageText}>{selected?.message}</Text>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC' },
  loadingText: { marginTop: 10, color: '#6B7280', fontSize: 13 },
  topBar: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pageTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  pageSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  markAllBtn: { backgroundColor: '#FFF7ED', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  markAllText: { color: '#EA580C', fontSize: 12, fontWeight: '700' },
  listContent: { padding: 16, gap: 12, paddingBottom: 32 },
  emptyBox: { alignItems: 'center', paddingVertical: 60, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#374151', marginTop: 12 },
  emptySub: { fontSize: 13, color: '#6B7280', textAlign: 'center', marginTop: 6, lineHeight: 19 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  cardUnread: {
    borderColor: '#FB923C',
    backgroundColor: '#FFFBF7',
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  shiftPill: { backgroundColor: '#FFEDD5', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  shiftPillText: { fontSize: 10.5, fontWeight: '800', color: '#C2410C' },
  timeText: { fontSize: 11.5, color: '#6B7280' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#EA580C' },
  cardTitle: { fontSize: 14.5, fontWeight: '700', color: '#111827', flex: 1 },
  cardSummary: { fontSize: 13, color: '#374151', lineHeight: 18 },
  tapHintRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: 10, gap: 4 },
  tapHint: { fontSize: 12, fontWeight: '600', color: '#EA580C' },
  modalContainer: { flex: 1, backgroundColor: '#F8FAFC' },
  modalHeader: {
    paddingTop: 50,
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#111827', flex: 1 },
  closeBtn: { padding: 4 },
  modalBody: { padding: 16, paddingBottom: 40, gap: 14 },
  metricsCard: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#E5E7EB' },
  metricsHeading: { fontSize: 12, fontWeight: '700', color: '#6B7280', marginBottom: 10, textTransform: 'uppercase' },
  metricsRow: { flexDirection: 'row', gap: 10 },
  metricCell: { flex: 1, backgroundColor: '#F9FAFB', padding: 10, borderRadius: 10 },
  metricLbl: { fontSize: 11, color: '#6B7280' },
  metricVal: { fontSize: 14, fontWeight: '800', color: '#111827', marginTop: 2 },
  rawMessageBox: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#E5E7EB' },
  rawMessageText: { fontSize: 13.5, color: '#1F2937', lineHeight: 21 },
});
