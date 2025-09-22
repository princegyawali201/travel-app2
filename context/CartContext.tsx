import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { supabase } from '../src/lib/supabase';
import { useAuth } from './AuthContext';

export type Souvenir = {
  id: string;  // Using string to match DB UUID or string ids
  name: string;
  price: number;
  image?: string;
  description?: string;
};

export type Order = {
  id: string;
  user_id: string;
  total_amount: number;
  currency: string;
  payment_status: string;
  payment_intent_id?: string;
  created_at: string;
  order_items?: OrderItem[];
};

export type OrderItem = {
  id: string;
  order_id: string;
  souvenir_id: string;
  quantity: number;
  unit_price: number;
  souvenir_name?: string;
};

type CartContextType = {
  cartItems: Souvenir[];
  addToCart: (item: Souvenir) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  getCartTotal: () => number;
  getCartItemCount: () => number;
  updateItemQuantity: (id: string, quantity: number) => void;
  orders: Order[];
  addOrder: (order: Order) => void;
  getOrders: () => Promise<void>;
  loading: boolean;
};

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider = ({ children }: { children: ReactNode }) => {
  const [cartItems, setCartItems] = useState<Souvenir[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);

  const addToCart = (item: Souvenir) => {
    setCartItems(prev => {
      const existingItem = prev.find(i => i.id === item.id);
      if (existingItem) {
        // If item exists, increase quantity (for now just add another instance)
        return [...prev, item];
      } else {
        return [...prev, item];
      }
    });
  };

  const removeFromCart = (id: string) => {
    setCartItems(prev => prev.filter(i => i.id !== id));
  };

  const clearCart = () => setCartItems([]);

  const getCartTotal = () => {
    return cartItems.reduce((sum, item) => sum + item.price, 0);
  };

  const getCartItemCount = () => {
    return cartItems.length;
  };

  const updateItemQuantity = (id: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(id);
      return;
    }
    
    setCartItems(prev => {
      const item = prev.find(i => i.id === id);
      if (!item) return prev;
      
      const newItems = prev.filter(i => i.id !== id);
      for (let i = 0; i < quantity; i++) {
        newItems.push(item);
      }
      return newItems;
    });
  };

  const addOrder = (order: Order) => {
    setOrders(prev => [order, ...prev]);
  };

  const getOrders = async () => {
    try {
      setLoading(true);
      
      // Get the current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        console.log('No user found, cannot fetch orders');
        return;
      }

      console.log('Fetching orders for user:', user.id);

      // Fetch orders with order items and souvenir details
      const { data: ordersData, error: ordersError } = await supabase
        .from('orders')
        .select(`
          *,
          order_items (
            *,
            souvenirs (
              name,
              price,
              image
            )
          )
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (ordersError) {
        console.error('Error fetching orders:', ordersError);
        return;
      }

      console.log('Fetched orders:', ordersData);

      // Transform the data to match our Order type
      const transformedOrders = ordersData?.map(order => ({
        ...order,
        order_items: order.order_items?.map((item: any) => ({
          ...item,
          souvenir_name: item.souvenirs?.name || 'Unknown Item'
        }))
      })) || [];

      setOrders(transformedOrders);
      console.log('Orders set in context:', transformedOrders);

    } catch (error) {
      console.error('Error in getOrders:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <CartContext.Provider value={{ 
      cartItems, 
      addToCart, 
      removeFromCart, 
      clearCart, 
      getCartTotal, 
      getCartItemCount,
      updateItemQuantity,
      orders,
      addOrder,
      getOrders,
      loading
    }}>
      {children}
    </CartContext.Provider>
  );
};

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within CartProvider');
  return context;
}
