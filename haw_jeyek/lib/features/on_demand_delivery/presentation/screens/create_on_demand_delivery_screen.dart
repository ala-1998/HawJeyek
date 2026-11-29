import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/location_picker_field.dart';
import '../../data/models/on_demand_delivery_model.dart';
import '../../data/repositories/on_demand_delivery_repository.dart';
import 'on_demand_delivery_detail_screen.dart';

class CreateOnDemandDeliveryScreen extends StatefulWidget {
  const CreateOnDemandDeliveryScreen({super.key});

  @override
  State<CreateOnDemandDeliveryScreen> createState() =>
      _CreateOnDemandDeliveryScreenState();
}

class _CreateOnDemandDeliveryScreenState
    extends State<CreateOnDemandDeliveryScreen> {
  final _formKey = GlobalKey<FormState>();
  final _repository = OnDemandDeliveryRepository();
  final _descriptionController = TextEditingController();
  final _pickupController = TextEditingController();
  final _dropoffController = TextEditingController();
  final _notesController = TextEditingController();
  final _pickupLatController = TextEditingController(text: '36.8065');
  final _pickupLngController = TextEditingController(text: '10.1815');
  final _dropoffLatController = TextEditingController(text: '36.8065');
  final _dropoffLngController = TextEditingController(text: '10.1815');
  String? _size;
  bool _isSubmitting = false;

  @override
  void dispose() {
    _descriptionController.dispose();
    _pickupController.dispose();
    _dropoffController.dispose();
    _notesController.dispose();
    _pickupLatController.dispose();
    _pickupLngController.dispose();
    _dropoffLatController.dispose();
    _dropoffLngController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_isSubmitting || !_formKey.currentState!.validate()) return;
    final pickupLat = double.tryParse(_pickupLatController.text);
    final pickupLng = double.tryParse(_pickupLngController.text);
    final dropoffLat = double.tryParse(_dropoffLatController.text);
    final dropoffLng = double.tryParse(_dropoffLngController.text);
    if (pickupLat == null ||
        pickupLng == null ||
        dropoffLat == null ||
        dropoffLng == null ||
        pickupLat < -90 ||
        pickupLat > 90 ||
        dropoffLat < -90 ||
        dropoffLat > 90 ||
        pickupLng < -180 ||
        pickupLng > 180 ||
        dropoffLng < -180 ||
        dropoffLng > 180) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Vérifiez les coordonnées des adresses.')),
      );
      return;
    }

    setState(() => _isSubmitting = true);
    try {
      final delivery = await _repository.createDelivery(
        description: _descriptionController.text.trim(),
        pickupAddress: OnDemandAddress(
          label: 'Pickup',
          address: _pickupController.text.trim(),
          lat: pickupLat,
          lng: pickupLng,
        ),
        dropoffAddress: OnDemandAddress(
          label: 'Destination',
          address: _dropoffController.text.trim(),
          lat: dropoffLat,
          lng: dropoffLng,
        ),
        notes: _notesController.text.trim(),
        size: _size,
      );
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => OnDemandDeliveryDetailScreen(delivery: delivery),
        ),
      );
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(_errorText(error)),
          backgroundColor: AppColors.danger,
        ),
      );
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  String _errorText(Object error) =>
      error.toString().replaceFirst('Exception: ', '');

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.bg,
      appBar: AppBar(
        backgroundColor: AppColors.black,
        foregroundColor: Colors.white,
        title: const Text(
          'Demander une livraison',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
      ),
      body: SafeArea(
        child: Form(
          key: _formKey,
          child: ListView(
            padding: const EdgeInsets.all(AppSpacing.lg),
            children: [
              _sectionTitle('Que souhaitez-vous faire livrer ?'),
              const SizedBox(height: AppSpacing.sm),
              TextFormField(
                controller: _descriptionController,
                minLines: 3,
                maxLines: 5,
                maxLength: 2000,
                decoration: const InputDecoration(
                  hintText:
                      'Ex. Récupérer un colis chez X et le déposer chez Y',
                  alignLabelWithHint: true,
                ),
                validator: (value) => value == null || value.trim().isEmpty
                    ? 'Décrivez ce que vous souhaitez faire livrer.'
                    : null,
              ),
              const SizedBox(height: AppSpacing.xl),
              _sectionTitle('Adresse de récupération'),
              const SizedBox(height: AppSpacing.sm),
              FormField<String>(
                initialValue: _pickupController.text.isEmpty
                    ? null
                    : _pickupController.text,
                validator: (value) => value == null || value.trim().isEmpty
                    ? 'Sélectionnez une adresse de récupération.'
                    : null,
                builder: (field) => Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    LocationPickerField(
                      initialAddress: field.value,
                      initialLatLng: LatLng(
                        double.tryParse(_pickupLatController.text) ?? 36.8065,
                        double.tryParse(_pickupLngController.text) ?? 10.1815,
                      ),
                      onPicked: (address, lat, lng) {
                        _pickupController.text = address;
                        _pickupLatController.text = lat.toStringAsFixed(6);
                        _pickupLngController.text = lng.toStringAsFixed(6);
                        field.didChange(address);
                      },
                    ),
                    if (field.hasError) ...[
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        field.errorText!,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.xl),
              _sectionTitle('Adresse de livraison'),
              const SizedBox(height: AppSpacing.sm),
              FormField<String>(
                initialValue: _dropoffController.text.isEmpty
                    ? null
                    : _dropoffController.text,
                validator: (value) => value == null || value.trim().isEmpty
                    ? 'Sélectionnez une adresse de destination.'
                    : null,
                builder: (field) => Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    LocationPickerField(
                      initialAddress: field.value,
                      initialLatLng: LatLng(
                        double.tryParse(_dropoffLatController.text) ?? 36.8065,
                        double.tryParse(_dropoffLngController.text) ?? 10.1815,
                      ),
                      onPicked: (address, lat, lng) {
                        _dropoffController.text = address;
                        _dropoffLatController.text = lat.toStringAsFixed(6);
                        _dropoffLngController.text = lng.toStringAsFixed(6);
                        field.didChange(address);
                      },
                    ),
                    if (field.hasError) ...[
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        field.errorText!,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.xl),
              _sectionTitle('Taille estimée'),
              const SizedBox(height: AppSpacing.sm),
              SegmentedButton<String>(
                segments: const [
                  ButtonSegment(
                    value: 'small',
                    label: Text('Petite'),
                    icon: Icon(Icons.inventory_2_outlined),
                  ),
                  ButtonSegment(
                    value: 'medium',
                    label: Text('Moyenne'),
                    icon: Icon(Icons.all_inbox_outlined),
                  ),
                  ButtonSegment(
                    value: 'large',
                    label: Text('Grande'),
                    icon: Icon(Icons.inventory_rounded),
                  ),
                ],
                selected: _size == null ? {} : {_size!},
                onSelectionChanged: (selection) {
                  setState(() => _size = selection.first);
                },
                emptySelectionAllowed: true,
                showSelectedIcon: false,
                style: SegmentedButton.styleFrom(
                  selectedBackgroundColor: AppColors.yellow,
                  selectedForegroundColor: AppColors.black,
                ),
              ),
              const SizedBox(height: AppSpacing.xl),
              _sectionTitle('Notes pour le livreur (facultatif)'),
              const SizedBox(height: AppSpacing.sm),
              TextField(
                controller: _notesController,
                minLines: 2,
                maxLines: 4,
                maxLength: 1000,
                decoration: const InputDecoration(
                  hintText: 'Informations utiles pour la récupération...',
                  alignLabelWithHint: true,
                ),
              ),
              const SizedBox(height: AppSpacing.xl),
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
                          strokeWidth: 2.5,
                          color: AppColors.black,
                        ),
                      )
                    : const Text('Envoyer la demande'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _sectionTitle(String text) => Text(
    text,
    style: const TextStyle(
      color: AppColors.textPrimary,
      fontSize: 15,
      fontWeight: FontWeight.w900,
    ),
  );
}
