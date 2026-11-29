import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:provider/provider.dart';

import '../../../../core/theme/app_theme.dart';
import '../providers/cart_provider.dart';
import '../../data/models/order_model.dart';
import '../../data/repositories/order_repository.dart';
import '../../../../l10n/generated/app_localizations.dart';

class CheckoutScreen extends StatefulWidget {
  static const String routeName = '/checkout';

  const CheckoutScreen({super.key});

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

enum PaymentChoice { cash, card, wallet }

class _CheckoutScreenState extends State<CheckoutScreen> {
  final _formKey = GlobalKey<FormState>();
  final _addressController = TextEditingController();
  final _notesController = TextEditingController();
  final _promoController = TextEditingController();
  final OrderRepository _orderRepository = OrderRepository();

  PaymentChoice _payment = PaymentChoice.cash;
  Position? _position;
  bool _locating = false;
  bool _submitting = false;
  bool _validatingPromo = false;
  String? _appliedPromoCode;
  String? _promoMessage;
  double? _validatedSubtotal;
  double _discountAmount = 0;
  double? _validatedDeliveryFee;
  double? _validatedTotal;

  @override
  void initState() {
    super.initState();
    _resolvePosition();
  }

  @override
  void dispose() {
    _addressController.dispose();
    _notesController.dispose();
    _promoController.dispose();
    super.dispose();
  }

  Future<void> _resolvePosition() async {
    setState(() => _locating = true);
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) throw Exception('Service de localisation désactivé.');

      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied ||
          perm == LocationPermission.deniedForever) {
        throw Exception('Permission de localisation refusée.');
      }
      _position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
        ),
      );
    } catch (_) {
      _position = Position(
        latitude: 36.8065,
        longitude: 10.1815,
        timestamp: DateTime.now(),
        accuracy: 0,
        altitude: 0,
        altitudeAccuracy: 0,
        heading: 0,
        headingAccuracy: 0,
        speed: 0,
        speedAccuracy: 0,
      );
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  String get _paymentPayload => switch (_payment) {
    PaymentChoice.cash => 'cash',
    PaymentChoice.card => 'card',
    PaymentChoice.wallet => 'wallet',
  };

  Future<void> _applyPromo(CartProvider cart) async {
    final code = _promoController.text.trim().toUpperCase();
    if (code.isEmpty || cart.storeId == null) return;

    setState(() {
      _validatingPromo = true;
      _promoMessage = null;
    });

    try {
      final result = await _orderRepository.validatePromoCode(
        storeId: cart.storeId!,
        items: cart.toOrderPayload(),
        code: code,
      );
      if (!mounted) return;
      setState(() {
        _appliedPromoCode = result.code;
        _validatedSubtotal = result.subtotal;
        _discountAmount = result.discountAmount;
        _validatedDeliveryFee = result.deliveryFee;
        _validatedTotal = result.total;
        _promoMessage = AppLocalizations.of(context)!.promoApplied;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _appliedPromoCode = null;
        _validatedSubtotal = null;
        _discountAmount = 0;
        _validatedDeliveryFee = null;
        _validatedTotal = null;
        _promoMessage = error.toString();
      });
    } finally {
      if (mounted) setState(() => _validatingPromo = false);
    }
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    if (!_formKey.currentState!.validate()) return;

    final cart = context.read<CartProvider>();
    if (cart.isEmpty || cart.storeId == null) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Votre panier est vide.')));
      return;
    }
    if (_position == null) {
      await _resolvePosition();
      if (_position == null) return;
    }

    setState(() => _submitting = true);

    try {
      final order = await _orderRepository.createOrder(
        storeId: cart.storeId!,
        items: cart.toOrderPayload(),
        address: _addressController.text.trim(),
        lat: _position!.latitude,
        lng: _position!.longitude,
        paymentMethod: _paymentPayload,
        notes: _notesController.text.trim(),
        promoCode: _appliedPromoCode,
      );

      if (!mounted) return;
      cart.clear();
      setState(() => _submitting = false);
      _showSuccessDialog(order);
    } catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.toString()),
          backgroundColor: AppColors.danger,
        ),
      );
    }
  }

  void _showSuccessDialog(OrderModel order) {
    showModalBottomSheet(
      context: context,
      isDismissible: false,
      enableDrag: false,
      backgroundColor: Colors.transparent,
      builder: (_) => _SuccessSheet(order: order),
    );
  }

  @override
  Widget build(BuildContext context) {
    final cart = context.watch<CartProvider>();
    final l10n = AppLocalizations.of(context)!;

    return Scaffold(
      backgroundColor: AppColors.bg,
      appBar: AppBar(
        backgroundColor: AppColors.bg,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () => Navigator.of(context).pop(),
        ),
        title: const Text(
          'Finaliser',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
      ),
      body: cart.isEmpty
          ? const Center(child: Text('Votre panier est vide.'))
          : Form(
              key: _formKey,
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Récap
                    const _SectionTitle('Récapitulatif'),
                    const SizedBox(height: 12),
                    _CartSummary(cart: cart),

                    const SizedBox(height: 24),

                    // Adresse
                    const _SectionTitle('Adresse de livraison'),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _addressController,
                      maxLines: 2,
                      validator: (v) {
                        if (v == null || v.trim().length < 5) {
                          return 'Veuillez saisir une adresse valide';
                        }
                        return null;
                      },
                      decoration: const InputDecoration(
                        hintText: 'Rue, immeuble, appartement...',
                        prefixIcon: Icon(Icons.location_on_outlined),
                      ),
                    ),
                    const SizedBox(height: 10),
                    _LocationBanner(
                      locating: _locating,
                      position: _position,
                      onRefresh: _resolvePosition,
                    ),

                    const SizedBox(height: 24),

                    // Code promo
                    _SectionTitle(l10n.promoCodeTitle),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _promoController,
                            textCapitalization: TextCapitalization.characters,
                            onChanged: (_) {
                              setState(() {
                                _appliedPromoCode = null;
                                _validatedSubtotal = null;
                                _discountAmount = 0;
                                _validatedDeliveryFee = null;
                                _validatedTotal = null;
                                _promoMessage = null;
                              });
                            },
                            decoration: InputDecoration(
                              hintText: l10n.promoCodeHint,
                              prefixIcon: const Icon(
                                Icons.local_offer_outlined,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        FilledButton(
                          onPressed: _validatingPromo
                              ? null
                              : () => _applyPromo(cart),
                          child: _validatingPromo
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : Text(l10n.applyPromo),
                        ),
                      ],
                    ),
                    if (_promoMessage != null) ...[
                      const SizedBox(height: 8),
                      Text(
                        _promoMessage!,
                        style: TextStyle(
                          color: _appliedPromoCode == null
                              ? AppColors.danger
                              : AppColors.success,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],

                    const SizedBox(height: 24),

                    // Paiement
                    const _SectionTitle('Mode de paiement'),
                    const SizedBox(height: 12),
                    _PaymentSelector(
                      value: _payment,
                      onChanged: (v) => setState(() => _payment = v),
                    ),

                    const SizedBox(height: 24),

                    // Notes
                    const _SectionTitle('Notes'),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _notesController,
                      maxLines: 3,
                      decoration: const InputDecoration(
                        hintText: 'Ex : Sonner à l\'interphone...',
                        prefixIcon: Padding(
                          padding: EdgeInsets.only(bottom: 40),
                          child: Icon(Icons.edit_note_rounded),
                        ),
                      ),
                    ),

                    const SizedBox(height: 24),

                    // Prix
                    const _SectionTitle('Détails du prix'),
                    const SizedBox(height: 12),
                    _PriceCard(
                      subtotal: _validatedSubtotal ?? cart.subtotal,
                      deliveryFee: _validatedDeliveryFee ?? cart.deliveryFee,
                      discountAmount: _discountAmount,
                      discountLabel: l10n.promoDiscount,
                      total: _validatedTotal ?? cart.total - _discountAmount,
                    ),

                    const SizedBox(height: 100),
                  ],
                ),
              ),
            ),
      bottomNavigationBar: cart.isEmpty
          ? null
          : SafeArea(
              child: Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.08),
                      blurRadius: 20,
                      offset: const Offset(0, -4),
                    ),
                  ],
                ),
                child: AppGradientButton(
                  label:
                      'Confirmer • ${(_validatedTotal ?? cart.total - _discountAmount).toStringAsFixed(2)} DT',
                  icon: Icons.check_circle_rounded,
                  onPressed: _submitting ? null : _submit,
                ),
              ),
            ),
    );
  }
}

// ---------- Widgets ----------

class _SectionTitle extends StatelessWidget {
  final String label;

  const _SectionTitle(this.label);

  @override
  Widget build(BuildContext context) {
    return Text(
      label,
      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w900),
    );
  }
}

class _CartSummary extends StatelessWidget {
  final CartProvider cart;

  const _CartSummary({required this.cart});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: AppColors.yellow.withValues(alpha: 0.2),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const Icon(
                  Icons.storefront_rounded,
                  color: AppColors.orangeDark,
                  size: 18,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  cart.storeName ?? 'Restaurant',
                  style: const TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 15,
                  ),
                ),
              ),
            ],
          ),
          const Divider(height: 24),
          ...cart.items.map((item) {
            return Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 3,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.yellow,
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      'x${item.quantity}',
                      style: const TextStyle(
                        fontWeight: FontWeight.w900,
                        color: Colors.black,
                        fontSize: 11,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          item.menuItem.name,
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 14,
                          ),
                        ),
                        if (item.selectedOptions.isNotEmpty)
                          Text(
                            item.selectedOptions.map((o) => o.name).join(' · '),
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: AppColors.textSecondary,
                            ),
                          ),
                      ],
                    ),
                  ),
                  Text(
                    '${item.totalPrice.toStringAsFixed(2)} DT',
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 14,
                    ),
                  ),
                ],
              ),
            );
          }),
        ],
      ),
    );
  }
}

class _LocationBanner extends StatelessWidget {
  final bool locating;
  final Position? position;
  final VoidCallback onRefresh;

  const _LocationBanner({
    required this.locating,
    required this.position,
    required this.onRefresh,
  });

  @override
  Widget build(BuildContext context) {
    final hasPos = position != null;

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: hasPos
            ? AppColors.success.withValues(alpha: 0.1)
            : AppColors.warning.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Row(
        children: [
          Icon(
            locating
                ? Icons.sync_rounded
                : (hasPos
                      ? Icons.check_circle_rounded
                      : Icons.error_outline_rounded),
            color: locating
                ? AppColors.warning
                : (hasPos ? AppColors.success : AppColors.danger),
            size: 20,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              locating
                  ? 'Localisation en cours...'
                  : (hasPos
                        ? '${position!.latitude.toStringAsFixed(4)}, ${position!.longitude.toStringAsFixed(4)}'
                        : 'Position indisponible'),
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          TextButton(
            onPressed: locating ? null : onRefresh,
            style: TextButton.styleFrom(
              foregroundColor: AppColors.orangeDark,
              padding: const EdgeInsets.symmetric(horizontal: 8),
            ),
            child: const Text(
              'Actualiser',
              style: TextStyle(fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
    );
  }
}

class _PaymentSelector extends StatelessWidget {
  final PaymentChoice value;
  final ValueChanged<PaymentChoice> onChanged;

  const _PaymentSelector({required this.value, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    final options = const [
      (
        choice: PaymentChoice.cash,
        label: 'Espèces',
        icon: Icons.payments_outlined,
      ),
      (
        choice: PaymentChoice.card,
        label: 'Carte',
        icon: Icons.credit_card_rounded,
      ),
      (
        choice: PaymentChoice.wallet,
        label: 'Wallet',
        icon: Icons.account_balance_wallet_outlined,
      ),
    ];

    return Row(
      children: options.map((opt) {
        final selected = opt.choice == value;
        return Expanded(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: GestureDetector(
              onTap: () => onChanged(opt.choice),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                padding: const EdgeInsets.symmetric(vertical: 16),
                decoration: BoxDecoration(
                  color: selected ? AppColors.black : Colors.white,
                  borderRadius: BorderRadius.circular(AppRadius.md),
                  border: Border.all(
                    color: selected ? AppColors.black : Colors.grey.shade200,
                    width: 1.5,
                  ),
                ),
                child: Column(
                  children: [
                    Icon(
                      opt.icon,
                      color: selected
                          ? AppColors.yellow
                          : AppColors.textSecondary,
                      size: 22,
                    ),
                    const SizedBox(height: 6),
                    Text(
                      opt.label,
                      style: TextStyle(
                        fontWeight: selected
                            ? FontWeight.w900
                            : FontWeight.w600,
                        color: selected ? Colors.white : AppColors.textPrimary,
                        fontSize: 12.5,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      }).toList(),
    );
  }
}

class _PriceCard extends StatelessWidget {
  final double subtotal;
  final double deliveryFee;
  final double discountAmount;
  final String discountLabel;
  final double total;

  const _PriceCard({
    required this.subtotal,
    required this.deliveryFee,
    required this.discountAmount,
    required this.discountLabel,
    required this.total,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Column(
        children: [
          _row('Sous-total', subtotal),
          const SizedBox(height: 8),
          _row('Livraison', deliveryFee),
          if (discountAmount > 0) ...[
            const SizedBox(height: 8),
            _row(discountLabel, -discountAmount),
          ],
          const Divider(height: 24),
          Row(
            children: [
              const Text(
                'Total',
                style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
              ),
              const Spacer(),
              Text(
                '${total.toStringAsFixed(2)} DT',
                style: const TextStyle(
                  fontWeight: FontWeight.w900,
                  fontSize: 18,
                  color: AppColors.orangeDark,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _row(String label, double value) {
    return Row(
      children: [
        Text(
          label,
          style: const TextStyle(
            color: AppColors.textSecondary,
            fontWeight: FontWeight.w600,
            fontSize: 14,
          ),
        ),
        const Spacer(),
        Text(
          '${value.toStringAsFixed(2)} DT',
          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
        ),
      ],
    );
  }
}

class _SuccessSheet extends StatelessWidget {
  final OrderModel order;

  const _SuccessSheet({required this.order});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      padding: const EdgeInsets.fromLTRB(24, 12, 24, 24),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: Colors.grey.shade300,
                borderRadius: BorderRadius.circular(4),
              ),
            ),
            const SizedBox(height: 24),
            Container(
              width: 80,
              height: 80,
              decoration: BoxDecoration(
                color: AppColors.success.withValues(alpha: 0.15),
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.check_circle_rounded,
                color: AppColors.success,
                size: 52,
              ),
            ),
            const SizedBox(height: 20),
            const Text(
              'Commande confirmée !',
              style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 8),
            Text(
              'Référence ${order.reference}',
              style: const TextStyle(
                color: AppColors.textTertiary,
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 24),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.bg,
                borderRadius: BorderRadius.circular(AppRadius.md),
              ),
              child: Row(
                children: [
                  _stat(
                    Icons.access_time_rounded,
                    '${order.etaMinutes} min',
                    'Arrivée',
                  ),
                  Container(width: 1, height: 40, color: Colors.grey.shade300),
                  _stat(
                    Icons.payments_rounded,
                    '${order.total.toStringAsFixed(2)} DT',
                    'Total',
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
            AppGradientButton(
              label: 'Voir ma commande',
              icon: Icons.receipt_long_rounded,
              onPressed: () {
                Navigator.of(context).pop();
                Navigator.of(
                  context,
                ).pushNamedAndRemoveUntil('/client/home', (route) => false);
              },
            ),
          ],
        ),
      ),
    );
  }

  Widget _stat(IconData icon, String value, String label) {
    return Expanded(
      child: Column(
        children: [
          Icon(icon, color: AppColors.orangeDark, size: 22),
          const SizedBox(height: 6),
          Text(
            value,
            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15),
          ),
          Text(
            label,
            style: const TextStyle(
              color: AppColors.textTertiary,
              fontSize: 11,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}
