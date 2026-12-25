import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../config/api';
import { useAuth } from '../context/AuthContext';

const formatCurrency = (n: number | undefined) => `₹${Number(n || 0).toFixed(2)}`;

export function DashboardScreen({ onOpenAlerts }: { onOpenAlerts: () => void }) {
  const { restaurant, branches, switchBranch, unreadCount, liveRefreshTick } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [stockTab, setStockTab] = useState<'DRINKS' | 'INGREDIENTS'>('DRINKS');
  const [stockSearch, setStockSearch] = useState('');
  const [branchModalVisible, setBranchModalVisible] = useState(false);
  const [switchingBranch, setSwitchingBranch] = useState(false);
  const fetchSeqRef = useRef(0);

  const loadDashboard = useCallback(async (isRefresh = false, silent = false) => {
    const seq = ++fetchSeqRef.current;
    if (isRefresh) setRefreshing(true);
    else if (!silent) setLoading(true);
    try {
      const res = await api.get('/notifications/owner/dashboard', {
        params: { _t: Date.now() },
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (seq !== fetchSeqRef.current) return;
      setData(res.data?.data || null);
      setLastSyncedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      console.error('Failed loading dashboard:', err);
    } finally {
      if (!silent) setLoading(false);
      if (isRefresh) setRefreshing(false);
    }
  }, []);

  // Initial load + instant Socket.IO triggered live stock & sales sync
  useEffect(() => {
    const isInitial = liveRefreshTick === 0;
    loadDashboard(false, !isInitial);
  }, [restaurant?._id, liveRefreshTick, loadDashboard]);

  // Foreground resume & 15s fallback sync for always-accurate live stock
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loadDashboard(false, true);
      }
    });
    const timer = setInterval(() => {
      loadDashboard(false, true);
    }, 15000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [loadDashboard]);

  const handleBranchSwitch = async (branchId: string) => {
    setSwitchingBranch(true);
    try {
      await switchBranch(branchId);
      setBranchModalVisible(false);
    } finally {
      setSwitchingBranch(false);
    }
  };

  if (loading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#EA580C" />
        <Text style={styles.loadingText}>Loading live sales & stock...</Text>
      </View>
    );
  }

  const todaySales = data?.todaySales || {};
  const drinksFin = data?.drinksFinancials || {};
  const drinksStock = data?.stock?.drinks || { items: [] };
  const ingStock = data?.stock?.ingredients || { items: [] };
  const topDishes = data?.topDishes || [];
  const trend = data?.sevenDayTrend || [];
  const maxTrendVal = Math.max(1, ...trend.map((t: any) => Number(t.totalSales || 0)));

  const q = stockSearch.trim().toLowerCase();
  const filteredDrinks = (drinksStock.items || []).filter((d: any) =>
    !q || d.name.toLowerCase().includes(q) || (d.category || '').toLowerCase().includes(q)
  );
  const filteredIngredients = (ingStock.items || []).filter((i: any) =>
    !q || i.name.toLowerCase().includes(q)
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadDashboard(true)} colors={['#EA580C']} />}
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.restName} numberOfLines={1}>
            {data?.restaurant?.name || restaurant?.name || 'My Restaurant'}
          </Text>
          <View style={styles.liveRow}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>
              Live • {data?.live?.occupiedTablesCount || 0} Tables • {data?.live?.activeOrdersCount || 0} Orders
              {lastSyncedAt ? ` • ${lastSyncedAt}` : ''}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity onPress={() => loadDashboard(true)} style={styles.iconBtn}>
            <Ionicons name="refresh-outline" size={20} color="#374151" />
          </TouchableOpacity>
          {branches.length > 1 && (
            <TouchableOpacity onPress={() => setBranchModalVisible(true)} style={styles.iconBtn}>
              <Ionicons name="git-branch-outline" size={20} color="#374151" />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={onOpenAlerts} style={styles.iconBtn}>
            <Ionicons name="notifications-outline" size={20} color="#374151" />
            {unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Hero Today Sales Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <Text style={styles.heroLabel}>TODAY'S PAID SALES</Text>
          <View style={styles.aovPill}>
            <Text style={styles.aovText}>AOV {formatCurrency(todaySales.avgOrderValue)}</Text>
          </View>
        </View>
        <Text style={styles.heroAmount}>{formatCurrency(todaySales.totalSales)}</Text>
        <View style={styles.heroStatsRow}>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatVal}>{todaySales.totalOrders || 0}</Text>
            <Text style={styles.heroStatLbl}>Total Orders</Text>
          </View>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatVal}>{todaySales.posOrdersCount || 0}</Text>
            <Text style={styles.heroStatLbl}>POS / Tables</Text>
          </View>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatVal}>{todaySales.onlineOrdersCount || 0}</Text>
            <Text style={styles.heroStatLbl}>Online / QR</Text>
          </View>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatVal}>₹{Number(todaySales.totalTaxes || 0).toFixed(0)}</Text>
            <Text style={styles.heroStatLbl}>GST</Text>
          </View>
        </View>
      </View>

      {/* Payment Breakdown */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Payment Breakdown (Today)</Text>
        <View style={styles.payGrid}>
          {[
            { label: 'Cash', val: todaySales.cash, color: '#059669', bg: '#ECFDF5', icon: 'cash-outline' as const },
            { label: 'UPI', val: todaySales.upi, color: '#2563EB', bg: '#EFF6FF', icon: 'phone-portrait-outline' as const },
            { label: 'Card', val: todaySales.card, color: '#7C3AED', bg: '#F5F3FF', icon: 'card-outline' as const },
            { label: 'Online', val: todaySales.onlinePayment, color: '#EA580C', bg: '#FFF7ED', icon: 'globe-outline' as const },
          ].map((p) => (
            <View key={p.label} style={[styles.payItem, { backgroundColor: p.bg }]}>
              <Ionicons name={p.icon} size={18} color={p.color} />
              <Text style={styles.payLabel}>{p.label}</Text>
              <Text style={[styles.payVal, { color: p.color }]}>{formatCurrency(p.val)}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* 7-Day Trend */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Last 7 Days Sales Trend</Text>
        <View style={styles.chartRow}>
          {trend.map((d: any) => {
            const pct = Math.max(6, Math.round((Number(d.totalSales || 0) / maxTrendVal) * 100));
            return (
              <View key={d.date} style={styles.barCol}>
                <Text style={styles.barValue}>
                  {d.totalSales >= 1000 ? `${(d.totalSales / 1000).toFixed(1)}k` : Math.round(d.totalSales)}
                </Text>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { height: `${pct}%` }]} />
                </View>
                <Text style={styles.barLabel}>{d.label}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Drinks Tab Financials */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Drinks Sales & Profit (Today)</Text>
          <View style={styles.marginPill}>
            <Text style={styles.marginText}>{Number(drinksFin.drinksMargin || 0).toFixed(1)}% Margin</Text>
          </View>
        </View>
        <View style={styles.finGrid}>
          <View style={styles.finBox}>
            <Text style={styles.finLbl}>Units Sold</Text>
            <Text style={styles.finVal}>{drinksFin.totalSoldUnits || 0}</Text>
          </View>
          <View style={styles.finBox}>
            <Text style={styles.finLbl}>Revenue (SP)</Text>
            <Text style={styles.finVal}>{formatCurrency(drinksFin.totalDrinksRevenue)}</Text>
          </View>
          <View style={styles.finBox}>
            <Text style={styles.finLbl}>Cost (CP)</Text>
            <Text style={styles.finVal}>{formatCurrency(drinksFin.totalDrinksCost)}</Text>
          </View>
          <View style={[styles.finBox, { backgroundColor: '#ECFDF5' }]}>
            <Text style={[styles.finLbl, { color: '#047857' }]}>Gross Profit</Text>
            <Text style={[styles.finVal, { color: '#047857' }]}>{formatCurrency(drinksFin.totalDrinksProfit)}</Text>
          </View>
        </View>
      </View>

      {/* Top Selling Dishes Today */}
      {topDishes.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Top Selling Dishes (Today)</Text>
          {topDishes.map((dish: any, idx: number) => (
            <View key={`${dish.name}-${idx}`} style={styles.listRow}>
              <View style={styles.rankBadge}>
                <Text style={styles.rankText}>{idx + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{dish.name}</Text>
                <Text style={styles.itemSub}>{dish.qty} orders</Text>
              </View>
              <Text style={styles.itemAmount}>{formatCurrency(dish.revenue)}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Live Stock Overview */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Live Stock Inventory</Text>

        <View style={styles.stockSummaryRow}>
          <View style={[styles.stockAlertPill, { backgroundColor: '#FEF2F2' }]}>
            <Text style={[styles.stockAlertText, { color: '#DC2626' }]}>
              Out of Stock: {(drinksStock.outOfStockCount || 0) + (ingStock.outOfStockCount || 0)}
            </Text>
          </View>
          <View style={[styles.stockAlertPill, { backgroundColor: '#FFFBEB' }]}>
            <Text style={[styles.stockAlertText, { color: '#D97706' }]}>
              Low Stock: {(drinksStock.lowStockCount || 0) + (ingStock.lowStockCount || 0)}
            </Text>
          </View>
        </View>

        <View style={styles.segmentRow}>
          <TouchableOpacity
            onPress={() => setStockTab('DRINKS')}
            style={[styles.segmentBtn, stockTab === 'DRINKS' && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, stockTab === 'DRINKS' && styles.segmentTextActive]}>
              Drinks ({drinksStock.totalItems || 0})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setStockTab('INGREDIENTS')}
            style={[styles.segmentBtn, stockTab === 'INGREDIENTS' && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, stockTab === 'INGREDIENTS' && styles.segmentTextActive]}>
              Kitchen Stock ({ingStock.totalItems || 0})
            </Text>
          </TouchableOpacity>
        </View>

        {stockTab === 'DRINKS' && (
          <View style={styles.valRow}>
            <Text style={styles.valText}>
              In Stock: {drinksStock.totalUnits || 0} units • Sold Today: {drinksFin.totalSoldUnits || 0} • Restocked: +{drinksFin.totalRestockedUnits || 0}
            </Text>
            <Text style={styles.valText}>
              SP Value: {formatCurrency(drinksStock.valuationSP)} • CP: {formatCurrency(drinksStock.valuationCP)}
            </Text>
          </View>
        )}

        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color="#9CA3AF" />
          <TextInput
            style={styles.searchInput}
            placeholder={stockTab === 'DRINKS' ? 'Search drinks...' : 'Search ingredients...'}
            placeholderTextColor="#9CA3AF"
            value={stockSearch}
            onChangeText={setStockSearch}
          />
        </View>

        {stockTab === 'DRINKS' ? (
          filteredDrinks.length === 0 ? (
            <Text style={styles.emptyText}>No matching drinks in stock.</Text>
          ) : (
            filteredDrinks.map((d: any) => (
              <View key={d._id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{d.name}</Text>
                  <Text style={styles.itemSub}>
                    {d.category} • SP ₹{d.sellingPrice} | CP ₹{d.costPrice}
                    {d.soldToday > 0 ? ` • Sold: ${d.soldToday}` : ''}
                    {d.restockedToday > 0 ? ` • Added: +${d.restockedToday}` : ''}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusChip,
                    d.status === 'OUT_OF_STOCK'
                      ? styles.chipRed
                      : d.status === 'LOW'
                      ? styles.chipAmber
                      : styles.chipGreen,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusChipText,
                      d.status === 'OUT_OF_STOCK'
                        ? { color: '#B91C1C' }
                        : d.status === 'LOW'
                        ? { color: '#B45309' }
                        : { color: '#047857' },
                    ]}
                  >
                    {d.currentStock} {d.unit}
                  </Text>
                </View>
              </View>
            ))
          )
        ) : filteredIngredients.length === 0 ? (
          <Text style={styles.emptyText}>No matching kitchen ingredients.</Text>
        ) : (
          filteredIngredients.map((ing: any) => (
            <View key={ing._id} style={styles.listRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{ing.name}</Text>
                <Text style={styles.itemSub}>Min alert: {ing.minimumStock} {ing.unit}</Text>
              </View>
              <View
                style={[
                  styles.statusChip,
                  ing.status === 'OUT_OF_STOCK'
                    ? styles.chipRed
                    : ing.status === 'LOW'
                    ? styles.chipAmber
                    : styles.chipGreen,
                ]}
              >
                <Text
                  style={[
                    styles.statusChipText,
                    ing.status === 'OUT_OF_STOCK'
                      ? { color: '#B91C1C' }
                      : ing.status === 'LOW'
                      ? { color: '#B45309' }
                      : { color: '#047857' },
                  ]}
                >
                  {Number(ing.currentStock).toFixed(2)} {ing.unit}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      {/* Branch Switcher Modal */}
      <Modal visible={branchModalVisible} transparent animationType="fade" onRequestClose={() => setBranchModalVisible(false)}>
        <Pressable style={styles.modalBg} onPress={() => setBranchModalVisible(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Switch Branch</Text>
            {branches.map((b: any) => {
              const active = b._id === restaurant?._id;
              return (
                <TouchableOpacity
                  key={b._id}
                  disabled={switchingBranch}
                  onPress={() => handleBranchSwitch(b._id)}
                  style={[styles.branchItem, active && styles.branchItemActive]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.branchName, active && { color: '#EA580C' }]}>{b.name}</Text>
                    <Text style={styles.branchCity}>{b.city || b.address}</Text>
                  </View>
                  {active && <Ionicons name="checkmark-circle" size={20} color="#EA580C" />}
                </TouchableOpacity>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC' },
  loadingText: { marginTop: 10, color: '#6B7280', fontSize: 13 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  restName: { fontSize: 20, fontWeight: '800', color: '#111827' },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#10B981' },
  liveText: { fontSize: 12, color: '#4B5563', fontWeight: '500' },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#DC2626',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  heroCard: {
    backgroundColor: '#EA580C',
    borderRadius: 20,
    padding: 18,
    shadowColor: '#EA580C',
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 12,
    elevation: 5,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroLabel: { color: '#FFEDD5', fontSize: 11, fontWeight: '700', letterSpacing: 0.7 },
  aovPill: { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  aovText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  heroAmount: { color: '#FFFFFF', fontSize: 32, fontWeight: '800', marginTop: 6, marginBottom: 14 },
  heroStatsRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.2)', paddingTop: 12 },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatVal: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  heroStatLbl: { color: '#FFEDD5', fontSize: 10.5, marginTop: 2 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#111827', marginBottom: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  payGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  payItem: { width: '48%', borderRadius: 12, padding: 12, gap: 4 },
  payLabel: { fontSize: 12, color: '#4B5563', fontWeight: '600' },
  payVal: { fontSize: 16, fontWeight: '800' },
  chartRow: { flexDirection: 'row', alignItems: 'flex-end', height: 130, gap: 6, paddingTop: 10 },
  barCol: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
  barValue: { fontSize: 10, color: '#6B7280', fontWeight: '600', marginBottom: 4 },
  barTrack: { width: '68%', height: 80, backgroundColor: '#F3F4F6', borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', backgroundColor: '#EA580C', borderRadius: 6 },
  barLabel: { fontSize: 11, color: '#4B5563', fontWeight: '600', marginTop: 4 },
  marginPill: { backgroundColor: '#ECFDF5', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  marginText: { color: '#047857', fontSize: 11, fontWeight: '700' },
  finGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  finBox: { width: '48%', backgroundColor: '#F9FAFB', borderRadius: 12, padding: 10 },
  finLbl: { fontSize: 11, color: '#6B7280', fontWeight: '600' },
  finVal: { fontSize: 15, color: '#111827', fontWeight: '800', marginTop: 2 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    gap: 10,
  },
  rankBadge: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: '#FFF7ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { fontSize: 12, fontWeight: '800', color: '#EA580C' },
  itemName: { fontSize: 13.5, fontWeight: '700', color: '#111827' },
  itemSub: { fontSize: 11.5, color: '#6B7280', marginTop: 2 },
  itemAmount: { fontSize: 13.5, fontWeight: '700', color: '#111827' },
  stockSummaryRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  stockAlertPill: { flex: 1, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, alignItems: 'center' },
  stockAlertText: { fontSize: 12, fontWeight: '700' },
  segmentRow: { flexDirection: 'row', backgroundColor: '#F3F4F6', borderRadius: 10, padding: 3, marginBottom: 10 },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segmentActive: { backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, elevation: 1 },
  segmentText: { fontSize: 12.5, fontWeight: '600', color: '#6B7280' },
  segmentTextActive: { color: '#EA580C', fontWeight: '700' },
  valRow: { marginBottom: 10, backgroundColor: '#F9FAFB', padding: 8, borderRadius: 8, gap: 2 },
  valText: { fontSize: 11.5, color: '#374151', fontWeight: '600' },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 10,
    marginBottom: 8,
    gap: 6,
  },
  searchInput: { flex: 1, height: 38, fontSize: 13, color: '#111827' },
  statusChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  chipGreen: { backgroundColor: '#ECFDF5' },
  chipAmber: { backgroundColor: '#FEF3C7' },
  chipRed: { backgroundColor: '#FEE2E2' },
  statusChipText: { fontSize: 12, fontWeight: '700' },
  emptyText: { textAlign: 'center', color: '#9CA3AF', paddingVertical: 16, fontSize: 13 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16 },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 12 },
  branchItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 8,
  },
  branchItemActive: { borderColor: '#EA580C', backgroundColor: '#FFF7ED' },
  branchName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  branchCity: { fontSize: 12, color: '#6B7280', marginTop: 2 },
});
