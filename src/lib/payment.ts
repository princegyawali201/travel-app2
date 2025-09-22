import { Alert } from 'react-native';
import { supabase } from './supabase';

// Test database connection and table access
export const testDatabaseConnection = async () => {
  try {
    console.log('Testing database connection...');
    
    // Test basic connection
    const { data: testData, error: testError } = await supabase
      .from('orders')
      .select('count')
      .limit(1);
    
    if (testError) {
      console.error('Database connection test failed:', testError);
      return { success: false, error: testError.message };
    }
    
    console.log('Database connection successful');
    
    // Test souvenirs table
    const { data: souvenirsTest, error: souvenirsError } = await supabase
      .from('souvenirs')
      .select('count')
      .limit(1);
    
    if (souvenirsError) {
      console.error('Souvenirs table access failed:', souvenirsError);
      return { success: false, error: `Souvenirs table error: ${souvenirsError.message}` };
    }
    
    console.log('All database tests passed');
    return { success: true };
  } catch (error) {
    console.error('Database test failed:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Unknown database error' 
    };
  }
};

// Payment configuration
export const PAYMENT_CONFIG = {
  currency: 'usd',
  description: 'Travel Souvenirs Purchase',
  successUrl: 'https://your-domain.com/success',
  cancelUrl: 'https://your-domain.com/cancel',
};

// Payment intent creation
export const createPaymentIntent = async (amount: number, souvenirIds: string[]) => {
  try {
    // In a real app, you'd call your backend API here
    // For demo purposes, we'll simulate the payment flow
    
    // Simulate API call delay
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Mock payment intent response
    const paymentIntent = {
      id: `pi_${Math.random().toString(36).substr(2, 9)}`,
      amount: amount * 100, // Convert to cents
      currency: PAYMENT_CONFIG.currency,
      status: 'requires_payment_method',
      client_secret: `pi_${Math.random().toString(36).substr(2, 9)}_secret_${Math.random().toString(36).substr(2, 9)}`,
    };
    
    return { success: true, data: paymentIntent };
  } catch (error) {
    console.error('Error creating payment intent:', error);
    return { success: false, error: 'Failed to create payment intent' };
  }
};

// Process payment
export const processPayment = async (
  paymentMethodId: string, 
  amount: number, 
  souvenirIds: string[],
  userId: string
) => {
  try {
    // Simulate payment processing
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Mock successful payment
    const payment = {
      id: `ch_${Math.random().toString(36).substr(2, 9)}`,
      amount: amount * 100,
      currency: PAYMENT_CONFIG.currency,
      status: 'succeeded',
      created: Date.now(),
    };
    
    // Save order to database
    const orderResult = await saveOrderToDatabase(payment, souvenirIds, userId);
    
    if (orderResult.success) {
      return { success: true, data: payment, orderId: orderResult.orderId };
    } else {
      return { success: false, error: 'Failed to save order' };
    }
  } catch (error) {
    console.error('Error processing payment:', error);
    return { success: false, error: 'Payment processing failed' };
  }
};

// Save order to database
const saveOrderToDatabase = async (
  payment: any, 
  souvenirIds: string[], 
  userId: string
) => {
  try {
    console.log('Starting to save order to database:', {
      payment,
      souvenirIds,
      userId,
      souvenirCount: souvenirIds.length
    });

    // First, get souvenir details to calculate proper pricing
    const { data: souvenirs, error: souvenirsError } = await supabase
      .from('souvenirs')
      .select('id, price')
      .in('id', souvenirIds);

    if (souvenirsError) {
      console.error('Error fetching souvenirs:', souvenirsError);
      throw new Error(`Failed to fetch souvenirs: ${souvenirsError.message}`);
    }

    if (!souvenirs || souvenirs.length === 0) {
      throw new Error('No souvenirs found for the provided IDs');
    }

    console.log('Fetched souvenirs:', souvenirs);

    // Calculate total amount from actual souvenir prices
    const totalAmount = souvenirs.reduce((sum, souvenir) => sum + souvenir.price, 0);
    
    console.log('Calculated total amount:', totalAmount);

    // Create order record
    const orderData = {
      user_id: userId,
      total_amount: totalAmount,
      currency: payment.currency || 'usd',
      payment_status: 'completed',
      payment_intent_id: payment.id,
      created_at: new Date().toISOString(),
    };

    console.log('Creating order with data:', orderData);

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert(orderData)
      .select()
      .single();

    if (orderError) {
      console.error('Order creation failed:', orderError);
      throw new Error(`Failed to create order: ${orderError.message}`);
    }

    console.log('Order created successfully:', order);

    // Create order items with proper pricing
    const orderItems = souvenirs.map(souvenir => ({
      order_id: order.id,
      souvenir_id: souvenir.id,
      quantity: 1,
      unit_price: souvenir.price,
      created_at: new Date().toISOString(),
    }));

    console.log('Creating order items:', orderItems);

    const { error: itemsError } = await supabase
      .from('order_items')
      .insert(orderItems);

    if (itemsError) {
      console.error('Order items creation failed:', itemsError);
      // Try to delete the order if items creation fails
      await supabase.from('orders').delete().eq('id', order.id);
      throw new Error(`Failed to create order items: ${itemsError.message}`);
    }

    console.log('Order items created successfully');
    console.log('Complete order saved with ID:', order.id);

    return { success: true, orderId: order.id };
  } catch (error) {
    console.error('Error saving order to database:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Failed to save order' 
    };
  }
};

// Get payment methods
export const getPaymentMethods = () => {
  return [
    { id: 'card', name: 'Credit/Debit Card', icon: 'credit-card' },
    { id: 'paypal', name: 'PayPal', icon: 'paypal' },
    { id: 'apple_pay', name: 'Apple Pay', icon: 'apple' },
    { id: 'google_pay', name: 'Google Pay', icon: 'google' },
  ];
};

// Validate payment form
export const validatePaymentForm = (cardNumber: string, expiryDate: string, cvv: string) => {
  const errors: string[] = [];

  if (!cardNumber || cardNumber.length < 13) {
    errors.push('Please enter a valid card number');
  }

  if (!expiryDate || !/^\d{2}\/\d{2}$/.test(expiryDate)) {
    errors.push('Please enter expiry date in MM/YY format');
  }

  if (!cvv || cvv.length < 3) {
    errors.push('Please enter a valid CVV');
  }

  return errors;
};

// Format card number for display
export const formatCardNumber = (cardNumber: string) => {
  const cleaned = cardNumber.replace(/\s/g, '');
  const groups = cleaned.match(/.{1,4}/g);
  return groups ? groups.join(' ') : cleaned;
};

// Format expiry date
export const formatExpiryDate = (text: string) => {
  const cleaned = text.replace(/\D/g, '');
  if (cleaned.length >= 2) {
    return cleaned.slice(0, 2) + '/' + cleaned.slice(2, 4);
  }
  return cleaned;
};
