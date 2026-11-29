import 'package:flutter/material.dart';

import '../../../../core/theme/app_theme.dart';

class OnDemandAddress {
  final String? label;
  final String address;
  final double lat;
  final double lng;

  const OnDemandAddress({
    this.label,
    required this.address,
    required this.lat,
    required this.lng,
  });

  factory OnDemandAddress.fromJson(Map<String, dynamic> json) {
    final address = json['address'];
    final lat = json['lat'];
    final lng = json['lng'];
    if (address is! String ||
        address.trim().isEmpty ||
        lat is! num ||
        lng is! num) {
      throw const FormatException('Adresse de livraison invalide.');
    }
    return OnDemandAddress(
      label: json['label']?.toString(),
      address: address,
      lat: lat.toDouble(),
      lng: lng.toDouble(),
    );
  }

  Map<String, dynamic> toJson() => {
    if (label != null && label!.isNotEmpty) 'label': label,
    'address': address,
    'lat': lat,
    'lng': lng,
  };
}

class OnDemandDeliveryModel {
  final String id;
  final String reference;
  final String description;
  final OnDemandAddress pickupAddress;
  final OnDemandAddress dropoffAddress;
  final String? notes;
  final String? size;
  final String status;
  final double? finalPrice;
  final double? distanceKm;
  final double? courierDistanceKm;
  final int? etaMinutes;
  final String? confirmationCode;
  final String? courierId;
  final String? courierName;
  final List<Map<String, dynamic>> statusHistory;
  final DateTime createdAt;

  const OnDemandDeliveryModel({
    required this.id,
    required this.reference,
    required this.description,
    required this.pickupAddress,
    required this.dropoffAddress,
    this.notes,
    this.size,
    required this.status,
    this.finalPrice,
    this.distanceKm,
    this.courierDistanceKm,
    this.etaMinutes,
    this.confirmationCode,
    this.courierId,
    this.courierName,
    required this.statusHistory,
    required this.createdAt,
  });

  factory OnDemandDeliveryModel.fromJson(Map<String, dynamic> json) {
    final courier = json['courierId'];
    final courierMap = courier is Map
        ? Map<String, dynamic>.from(courier)
        : const <String, dynamic>{};
    final history = json['statusHistory'];
    final createdAt = DateTime.tryParse(json['createdAt']?.toString() ?? '');
    if (createdAt == null) {
      throw const FormatException('Date de demande invalide.');
    }

    return OnDemandDeliveryModel(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      reference: (json['reference'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      pickupAddress: OnDemandAddress.fromJson(_asMap(json['pickupAddress'])),
      dropoffAddress: OnDemandAddress.fromJson(_asMap(json['dropoffAddress'])),
      notes: json['notes']?.toString(),
      size: json['size']?.toString(),
      status: (json['status'] ?? 'pending').toString(),
      finalPrice: (json['finalPrice'] as num?)?.toDouble(),
      distanceKm: (json['distanceKm'] as num?)?.toDouble(),
      courierDistanceKm: (json['courierDistanceKm'] as num?)?.toDouble(),
      etaMinutes: (json['etaMinutes'] as num?)?.toInt(),
      confirmationCode: json['confirmationCode']?.toString(),
      courierId: courier is Map
          ? (courierMap['_id'] ?? courierMap['id'] ?? '').toString()
          : courier?.toString(),
      courierName: courierMap['name']?.toString(),
      statusHistory: history is List
          ? history
                .whereType<Map>()
                .map((item) => Map<String, dynamic>.from(item))
                .toList()
          : const [],
      createdAt: createdAt,
    );
  }

  bool get isPending => status == 'pending' || status == 'offer_received';

  bool get isActive =>
      status == 'accepted' || status == 'picked_up' || status == 'in_transit';

  bool get canCancel =>
      status == 'pending' || status == 'offer_received' || status == 'accepted';

  String get statusLabel {
    switch (status) {
      case 'pending':
        return 'En attente d’offres';
      case 'offer_received':
        return 'Offres reçues';
      case 'accepted':
        return 'Offre acceptée';
      case 'picked_up':
        return 'Colis récupéré';
      case 'in_transit':
        return 'En cours de livraison';
      case 'delivered':
        return 'Livrée';
      case 'cancelled':
        return 'Annulée';
      default:
        return 'Statut inconnu';
    }
  }

  Color get statusColor {
    switch (status) {
      case 'pending':
        return AppColors.warning;
      case 'offer_received':
        return AppColors.orange;
      case 'accepted':
      case 'picked_up':
      case 'in_transit':
        return AppColors.info;
      case 'delivered':
        return AppColors.success;
      case 'cancelled':
        return AppColors.danger;
      default:
        return AppColors.textSecondary;
    }
  }

  Map<String, dynamic> toJson() => {
    '_id': id,
    'reference': reference,
    'description': description,
    'pickupAddress': pickupAddress.toJson(),
    'dropoffAddress': dropoffAddress.toJson(),
    'notes': notes,
    'size': size,
    'status': status,
    'finalPrice': finalPrice,
    'distanceKm': distanceKm,
    'courierDistanceKm': courierDistanceKm,
    'etaMinutes': etaMinutes,
    'confirmationCode': confirmationCode,
    'courierId': courierId,
    'statusHistory': statusHistory,
    'createdAt': createdAt.toIso8601String(),
  };
}

Map<String, dynamic> _asMap(dynamic value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return Map<String, dynamic>.from(value);
  return const {};
}
