class ReviewModel {
  final String id;
  final String orderId;
  final String targetId;
  final String targetType; // 'store' | 'courier' | 'customer'
  final int rating;
  final String comment;
  final List<String> tags;
  final DateTime createdAt;

  const ReviewModel({
    required this.id,
    required this.orderId,
    required this.targetId,
    required this.targetType,
    required this.rating,
    required this.comment,
    required this.tags,
    required this.createdAt,
  });

  factory ReviewModel.fromJson(Map<String, dynamic> json) {
    return ReviewModel(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      orderId: (json['orderId'] ?? '').toString(),
      targetId: (json['targetId'] ?? '').toString(),
      targetType: (json['targetType'] ?? 'store').toString(),
      rating: (json['rating'] as num?)?.toInt() ?? 0,
      comment: (json['comment'] ?? '').toString(),
      tags: ((json['tags'] as List?) ?? const []).map((e) => e.toString()).toList(),
      createdAt: DateTime.tryParse(json['createdAt']?.toString() ?? '') ??
          DateTime.now(),
    );
  }
}

class TargetRating {
  final double avg;
  final int count;
  const TargetRating({required this.avg, required this.count});

  factory TargetRating.fromJson(Map<String, dynamic> json) {
    return TargetRating(
      avg: (json['avg'] as num?)?.toDouble() ?? 0,
      count: (json['count'] as num?)?.toInt() ?? 0,
    );
  }
}