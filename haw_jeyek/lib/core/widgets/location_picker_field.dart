import 'dart:async';

import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';
import 'package:osm_location_picker/osm_location_picker.dart';

import '../theme/app_theme.dart';

class LocationPickerField extends StatefulWidget {
  const LocationPickerField({
    super.key,
    this.initialAddress,
    this.initialLatLng,
    required this.onPicked,
  });

  final String? initialAddress;
  final LatLng? initialLatLng;
  final void Function(String address, double lat, double lng) onPicked;

  @override
  State<LocationPickerField> createState() => _LocationPickerFieldState();
}

class _LocationPickerFieldState extends State<LocationPickerField> {
  static const LatLng _tunisCenter = LatLng(36.8065, 10.1815);
  static final LocationPickerTheme _pickerTheme =
      LocationPickerTheme.fromPrimary(AppColors.orange);
  static const LocationPickerConfig _pickerConfig = LocationPickerConfig(
    acceptLanguage: 'fr',
    fallbackCenter: _tunisCenter,
    initialZoom: 15,
    nominatimUserAgent: 'HawJeyek/1.0.0',
    userAgentPackageName: 'com.hawjeyek.app.haw_jeyek',
    showSearch: false,
  );

  String? _selectedAddress;
  LatLng? _selectedLatLng;
  bool _isOpening = false;

  @override
  void initState() {
    super.initState();
    _selectedAddress = widget.initialAddress;
    _selectedLatLng = widget.initialLatLng;
  }

  @override
  void didUpdateWidget(covariant LocationPickerField oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialAddress != widget.initialAddress ||
        oldWidget.initialLatLng != widget.initialLatLng) {
      _selectedAddress = widget.initialAddress;
      _selectedLatLng = widget.initialLatLng;
    }
  }

  Future<void> _openPicker() async {
    if (_isOpening) return;
    setState(() => _isOpening = true);

    final defaultDependencies = LocationPickerDependencies.defaults(
      _pickerConfig,
    );
    final dependencies = LocationPickerDependencies(
      addressLookup: _RateLimitedAddressLookup(
        defaultDependencies.addressLookup,
      ),
      deviceLocation: defaultDependencies.deviceLocation,
      networkStatus: defaultDependencies.networkStatus,
      placeSearch: defaultDependencies.placeSearch,
    );

    try {
      final location = await Navigator.of(context).push<LocationModel>(
        MaterialPageRoute<LocationModel>(
          builder: (_) => LocationPickerView(
            initialAddress: _selectedAddress,
            initialLatLng: _selectedLatLng ?? _tunisCenter,
            theme: _pickerTheme,
            config: _pickerConfig,
            dependencies: dependencies,
          ),
        ),
      );

      if (location != null && mounted) {
        final address = location.address?.trim();
        final latLng = location.latLng;
        if (address == null || address.isEmpty || latLng == null) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('La carte n’a renvoyé aucune adresse valide.'),
            ),
          );
          return;
        }

        setState(() {
          _selectedAddress = address;
          _selectedLatLng = latLng;
        });
        widget.onPicked(address, latLng.latitude, latLng.longitude);
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Impossible d’ouvrir la carte : $error'),
            backgroundColor: AppColors.danger,
          ),
        );
      }
    } finally {
      defaultDependencies.close();
      if (mounted) setState(() => _isOpening = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final address = _selectedAddress?.trim();
    final hasAddress = address != null && address.isNotEmpty;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.all(AppSpacing.md),
          decoration: BoxDecoration(
            color: AppColors.card,
            borderRadius: BorderRadius.circular(AppRadius.md),
            border: Border.all(color: AppColors.surface),
          ),
          child: Row(
            children: [
              const Icon(
                Icons.location_on_rounded,
                color: AppColors.orangeDark,
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  hasAddress ? address : 'Aucune adresse sélectionnée',
                  style: TextStyle(
                    color: hasAddress
                        ? AppColors.textPrimary
                        : AppColors.textTertiary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        OutlinedButton.icon(
          onPressed: _isOpening ? null : _openPicker,
          icon: _isOpening
              ? const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: AppColors.orangeDark,
                  ),
                )
              : const Icon(Icons.map_outlined),
          label: Text(
            _isOpening ? 'Ouverture de la carte...' : 'Choisir sur la carte',
          ),
          style: OutlinedButton.styleFrom(
            foregroundColor: AppColors.textPrimary,
            side: const BorderSide(color: AppColors.orange),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(AppRadius.md),
            ),
          ),
        ),
        if (hasAddress && _selectedLatLng != null) ...[
          const SizedBox(height: AppSpacing.md),
          LocationMapPreview(
            location: _selectedLatLng!,
            theme: _pickerTheme,
            config: _pickerConfig,
            height: 160,
            borderRadius: BorderRadius.circular(AppRadius.md),
          ),
        ],
      ],
    );
  }
}

class _RateLimitedAddressLookup implements AddressLookup {
  _RateLimitedAddressLookup(this._delegate);

  static Future<void> _requestQueue = Future<void>.value();
  static DateTime? _lastRequestAt;

  final AddressLookup _delegate;

  @override
  String? cachedAddress(LatLng position) => _delegate.cachedAddress(position);

  @override
  Future<String> addressFor(LatLng position) async {
    final cached = cachedAddress(position);
    if (cached != null) return cached;

    final completer = Completer<String>();
    _requestQueue = _requestQueue.then<void>((_) async {
      try {
        final cachedAfterQueue = cachedAddress(position);
        if (cachedAfterQueue != null) {
          completer.complete(cachedAfterQueue);
          return;
        }

        final lastRequestAt = _lastRequestAt;
        if (lastRequestAt != null) {
          final wait =
              const Duration(seconds: 1) -
              DateTime.now().difference(lastRequestAt);
          if (wait > Duration.zero) await Future<void>.delayed(wait);
        }

        _lastRequestAt = DateTime.now();
        completer.complete(await _delegate.addressFor(position));
      } catch (error, stackTrace) {
        completer.completeError(error, stackTrace);
      }
    });

    return completer.future;
  }
}
