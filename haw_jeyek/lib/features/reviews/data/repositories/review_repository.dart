import '../../../../core/network/api_service.dart';
import '../models/review_model.dart';

class ReviewRepository {
  final ApiService _api = ApiService();

  Future<({ReviewModel review, TargetRating targetRating})> submitReview({
    required String orderId,
    required String targetType,
    required int rating,
    String comment = '',
    List<String> tags = const [],
  }) async {
    final response = await _api.dio.post(
      '/reviews',
      data: {
        'orderId': orderId,
        'targetType': targetType,
        'rating': rating,
        'comment': comment,
        'tags': tags,
      },
    );

    final data = response.data['data'] as Map<String, dynamic>;
    return (
    review: ReviewModel.fromJson(data['review'] as Map<String, dynamic>),
    targetRating:
    TargetRating.fromJson(data['targetRating'] as Map<String, dynamic>),
    );
  }

  Future<Set<String>> fetchReviewedTargets(String orderId) async {
    final response = await _api.dio.get('/reviews/order/$orderId');
    final data = response.data['data'] as Map<String, dynamic>;
    final list = (data['reviewedTargets'] as List?) ?? const [];
    return list.map((e) => e.toString()).toSet();
  }
}