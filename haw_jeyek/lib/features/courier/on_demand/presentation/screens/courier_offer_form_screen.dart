import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../../core/theme/app_theme.dart';
import '../../../../on_demand_delivery/data/models/delivery_offer_model.dart';
import '../../../../on_demand_delivery/data/models/on_demand_delivery_model.dart';
import '../../data/repositories/courier_on_demand_repository.dart';

class CourierOfferFormScreen extends StatefulWidget {
  final OnDemandDeliveryModel delivery;

  const CourierOfferFormScreen({super.key, required this.delivery});

  @override
  State<CourierOfferFormScreen> createState() => _CourierOfferFormScreenState();
}

class _CourierOfferFormScreenState extends State<CourierOfferFormScreen> {
  final _formKey = GlobalKey<FormState>();
  final _repository = CourierOnDemandRepository();
  final _amountController = TextEditingController();
  final _messageController = TextEditingController();
  bool _isSubmitting = false;

  @override
  void dispose() {
    _amountController.dispose();
    _messageController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_isSubmitting || !_formKey.currentState!.validate()) return;
    final amount = double.tryParse(_amountController.text.replaceAll(',', '.'));
    if (amount == null || !amount.isFinite || amount <= 0) {
      return;
    }
    setState(() => _isSubmitting = true);
    try {
      final offer = await _repository.submitOffer(
        deliveryId: widget.delivery.id,
        amount: amount,
        message: _messageController.text.trim(),
      );
      if (!mounted) return;
      Navigator.of(context).pop<DeliveryOfferModel>(offer);
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(error.toString().replaceFirst('Exception: ', '')),
          backgroundColor: AppColors.danger,
        ),
      );
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final delivery = widget.delivery;
    return Scaffold(
      backgroundColor: AppColors.bg,
      appBar: AppBar(
        backgroundColor: AppColors.black,
        foregroundColor: Colors.white,
        title: const Text(
          'Proposer un prix',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
      ),
      body: SafeArea(
        child: Form(
          key: _formKey,
          child: ListView(
            padding: const EdgeInsets.all(AppSpacing.lg),
            children: [
              Container(
                padding: const EdgeInsets.all(AppSpacing.lg),
                decoration: BoxDecoration(
                  color: AppColors.card,
                  borderRadius: BorderRadius.circular(AppRadius.lg),
                  boxShadow: AppShadow.soft,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      delivery.reference,
                      style: const TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      delivery.description,
                      style: const TextStyle(
                        color: AppColors.textPrimary,
                        fontSize: 16,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    _address(
                      Icons.trip_origin_rounded,
                      AppColors.orangeDark,
                      delivery.pickupAddress.address,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    _address(
                      Icons.location_on_rounded,
                      AppColors.success,
                      delivery.dropoffAddress.address,
                    ),
                    if (delivery.courierDistanceKm != null) ...[
                      const SizedBox(height: AppSpacing.md),
                      Text(
                        'À ${delivery.courierDistanceKm!.toStringAsFixed(1)} km du pickup',
                        style: const TextStyle(
                          color: AppColors.textSecondary,
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.xl),
              const Text(
                'Votre prix (DT)',
                style: TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 15,
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              TextFormField(
                controller: _amountController,
                autofocus: true,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                inputFormatters: [
                  FilteringTextInputFormatter.allow(
                    RegExp(r'^\d*[,.]?\d{0,2}'),
                  ),
                ],
                decoration: const InputDecoration(
                  hintText: 'Ex. 12.50',
                  suffixText: 'DT',
                  prefixIcon: Icon(Icons.payments_outlined),
                ),
                validator: (value) {
                  final amount = double.tryParse(
                    (value ?? '').replaceAll(',', '.'),
                  );
                  if (amount == null || !amount.isFinite || amount <= 0) {
                    return 'Saisissez un montant valide supérieur à zéro.';
                  }
                  if (amount > 100000) return 'Montant trop élevé.';
                  return null;
                },
              ),
              const SizedBox(height: AppSpacing.lg),
              const Text(
                'Message (facultatif)',
                style: TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 15,
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              TextField(
                controller: _messageController,
                minLines: 2,
                maxLines: 4,
                maxLength: 500,
                decoration: const InputDecoration(
                  hintText: 'Ajoutez une précision au client...',
                  alignLabelWithHint: true,
                ),
              ),
              const SizedBox(height: AppSpacing.lg),
              FilledButton(
                onPressed: _isSubmitting ? null : _submit,
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.yellow,
                  foregroundColor: AppColors.black,
                  minimumSize: const Size.fromHeight(56),
                ),
                child: _isSubmitting
                    ? const SizedBox(
                        width: 22,
                        height: 22,
                        child: CircularProgressIndicator(
                          color: AppColors.black,
                          strokeWidth: 2.5,
                        ),
                      )
                    : const Text('Envoyer mon offre'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _address(IconData icon, Color color, String address) {
    return Row(
      children: [
        Icon(icon, size: 16, color: color),
        const SizedBox(width: AppSpacing.sm),
        Expanded(
          child: Text(
            address,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              color: AppColors.textSecondary,
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    );
  }
}
