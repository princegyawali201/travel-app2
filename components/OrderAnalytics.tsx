import React from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import Icon from 'react-native-vector-icons/FontAwesome';

const { width } = Dimensions.get('window');

interface OrderAnalyticsProps {
  totalOrders: number;
  totalRevenue: number;
  averageOrderValue: number;
  topSellingItems: Array<{ name: string; quantity: number }>;
}

export default function OrderAnalytics({
  totalOrders,
  totalRevenue,
  averageOrderValue,
  topSellingItems
}: OrderAnalyticsProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Order Analytics</Text>
      
      <View style={styles.statsGrid}>
        <View style={styles.statCard}>
          <Icon name="shopping-bag" size={24} color="#007bff" />
          <Text style={styles.statValue}>{totalOrders}</Text>
          <Text style={styles.statLabel}>Total Orders</Text>
        </View>
        
        <View style={styles.statCard}>
          <Icon name="dollar-sign" size={24} color="#28a745" />
          <Text style={styles.statValue}>${totalRevenue.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Total Revenue</Text>
        </View>
        
        <View style={styles.statCard}>
          <Icon name="chart-line" size={24} color="#ffc107" />
          <Text style={styles.statValue}>${averageOrderValue.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Avg Order Value</Text>
        </View>
      </View>
      
      {topSellingItems.length > 0 && (
        <View style={styles.topSellersSection}>
          <Text style={styles.sectionTitle}>Top Selling Items</Text>
          {topSellingItems.slice(0, 3).map((item, index) => (
            <View key={index} style={styles.topSellerItem}>
              <Text style={styles.rank}>#{index + 1}</Text>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.itemQuantity}>{item.quantity} sold</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    margin: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 20,
    textAlign: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    marginHorizontal: 5,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 8,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },
  topSellersSection: {
    borderTopWidth: 1,
    borderTopColor: '#eee',
    paddingTop: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 15,
  },
  topSellerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  rank: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#007bff',
    marginRight: 15,
    minWidth: 30,
  },
  itemName: {
    flex: 1,
    fontSize: 16,
    color: '#333',
  },
  itemQuantity: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
});
