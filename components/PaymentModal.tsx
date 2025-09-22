import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  ScrollView,
  Dimensions,
} from 'react-native';
import Icon from 'react-native-vector-icons/FontAwesome';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { 
  processPayment, 
  validatePaymentForm, 
  formatCardNumber, 
  formatExpiryDate,
  getPaymentMethods
} from '../src/lib/payment';

const { width } = Dimensions.get('window');

interface PaymentModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: (orderId: string) => void;
  amount: number;
  souvenirIds: string[];
}

export default function PaymentModal({ 
  visible, 
  onClose, 
  onSuccess, 
  amount, 
  souvenirIds 
}: PaymentModalProps) {
  const { user } = useAuth();
  const { clearCart } = useCart();
  
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('card');
  const [cardNumber, setCardNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [cvv, setCvv] = useState('');
  const [cardholderName, setCardholderName] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const paymentMethods = getPaymentMethods();

  const handlePayment = async () => {
    if (selectedPaymentMethod === 'card') {
      const errors = validatePaymentForm(cardNumber, expiryDate, cvv);
      if (errors.length > 0) {
        Alert.alert('Validation Error', errors.join('\n'));
        return;
      }
      if (!cardholderName.trim()) {
        Alert.alert('Error', 'Please enter cardholder name');
        return;
      }
    }

    setIsProcessing(true);
    
    try {
      const result = await processPayment(
        selectedPaymentMethod,
        amount,
        souvenirIds,
        user?.id || ''
      );

      if (result.success) {
        Alert.alert(
          'Payment Successful!',
          `Your order has been placed successfully.\nOrder ID: ${result.orderId}\nAmount: $${amount.toFixed(2)}`,
          [
            {
              text: 'Great!',
              onPress: () => {
                clearCart();
                onSuccess(result.orderId);
                onClose();
              }
            }
          ]
        );
      } else {
        Alert.alert('Payment Failed', result.error || 'An error occurred during payment');
      }
    } catch (error) {
      console.error('Payment error:', error);
      Alert.alert('Error', 'An unexpected error occurred. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCardNumberChange = (text: string) => {
    const cleaned = text.replace(/\D/g, '');
    const formatted = formatCardNumber(cleaned);
    setCardNumber(formatted);
  };

  const handleExpiryDateChange = (text: string) => {
    const formatted = formatExpiryDate(text);
    setExpiryDate(formatted);
  };

  const renderPaymentMethod = (method: any) => (
    <TouchableOpacity
      key={method.id}
      style={[
        styles.paymentMethodOption,
        selectedPaymentMethod === method.id && styles.paymentMethodSelected
      ]}
      onPress={() => setSelectedPaymentMethod(method.id)}
    >
      <Icon 
        name={method.icon as any} 
        size={20} 
        color={selectedPaymentMethod === method.id ? '#fff' : '#007bff'} 
      />
      <Text style={[
        styles.paymentMethodText,
        selectedPaymentMethod === method.id && styles.paymentMethodTextSelected
      ]}>
        {method.name}
      </Text>
    </TouchableOpacity>
  );

  const renderCardForm = () => (
    <View style={styles.formSection}>
      <Text style={styles.formLabel}>Card Number</Text>
      <TextInput
        style={styles.formInput}
        placeholder="1234 5678 9012 3456"
        value={cardNumber}
        onChangeText={handleCardNumberChange}
        keyboardType="numeric"
        maxLength={19}
      />
      
      <View style={styles.row}>
        <View style={styles.halfWidth}>
          <Text style={styles.formLabel}>Expiry Date</Text>
          <TextInput
            style={styles.formInput}
            placeholder="MM/YY"
            value={expiryDate}
            onChangeText={handleExpiryDateChange}
            keyboardType="numeric"
            maxLength={5}
          />
        </View>
        <View style={styles.halfWidth}>
          <Text style={styles.formLabel}>CVV</Text>
          <TextInput
            style={styles.formInput}
            placeholder="123"
            value={cvv}
            onChangeText={setCvv}
            keyboardType="numeric"
            maxLength={4}
          />
        </View>
      </View>
      
      <Text style={styles.formLabel}>Cardholder Name</Text>
      <TextInput
        style={styles.formInput}
        placeholder="John Doe"
        value={cardholderName}
        onChangeText={setCardholderName}
        autoCapitalize="words"
      />
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <View style={styles.header}>
            <Text style={styles.title}>Complete Payment</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Icon name="times" size={24} color="#666" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.summarySection}>
              <Text style={styles.summaryTitle}>Order Summary</Text>
              <Text style={styles.summaryAmount}>Total: ${amount.toFixed(2)}</Text>
              <Text style={styles.summaryItems}>{souvenirIds.length} item(s)</Text>
            </View>

            <View style={styles.paymentMethodsSection}>
              <Text style={styles.sectionTitle}>Payment Method</Text>
              <View style={styles.paymentMethodsGrid}>
                {paymentMethods.map(renderPaymentMethod)}
              </View>
            </View>

            {selectedPaymentMethod === 'card' && renderCardForm()}

            <TouchableOpacity
              style={[styles.payButton, isProcessing && styles.payButtonDisabled]}
              onPress={handlePayment}
              disabled={isProcessing}
            >
              {isProcessing ? (
                <View style={styles.processingContainer}>
                  <ActivityIndicator color="#fff" size="small" />
                  <Text style={styles.payButtonText}>Processing...</Text>
                </View>
              ) : (
                <Text style={styles.payButtonText}>Pay ${amount.toFixed(2)}</Text>
              )}
            </TouchableOpacity>

            <View style={styles.securityNote}>
              <Icon name="lock" size={16} color="#666" />
              <Text style={styles.securityText}>
                Your payment information is secure and encrypted
              </Text>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modal: {
    backgroundColor: '#fff',
    borderRadius: 20,
    width: width * 0.9,
    maxHeight: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
  },
  closeButton: {
    padding: 5,
  },
  content: {
    padding: 20,
  },
  summarySection: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    padding: 20,
    marginBottom: 20,
    alignItems: 'center',
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 10,
  },
  summaryAmount: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#007bff',
    marginBottom: 5,
  },
  summaryItems: {
    fontSize: 16,
    color: '#666',
  },
  paymentMethodsSection: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 15,
  },
  paymentMethodsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  paymentMethodOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#e0e0e0',
    minWidth: 120,
    justifyContent: 'center',
  },
  paymentMethodSelected: {
    backgroundColor: '#007bff',
    borderColor: '#007bff',
  },
  paymentMethodText: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '500',
    color: '#007bff',
  },
  paymentMethodTextSelected: {
    color: '#fff',
  },
  formSection: {
    marginBottom: 20,
  },
  formLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  formInput: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 10,
    padding: 15,
    fontSize: 16,
    marginBottom: 15,
    backgroundColor: '#f8f9fa',
  },
  row: {
    flexDirection: 'row',
    gap: 15,
  },
  halfWidth: {
    flex: 1,
  },
  payButton: {
    backgroundColor: '#007bff',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    marginBottom: 20,
  },
  payButtonDisabled: {
    backgroundColor: '#ccc',
  },
  processingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  payButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
  },
  securityText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
});
