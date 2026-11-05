import '../../../../core/network/api_service.dart';
import '../models/chat_message_model.dart';

class ChatRepository {
  final ApiService _api = ApiService();

  Future<List<ChatMessageModel>> fetchMessages(String orderId) async {
    final response = await _api.dio.get('/chat/$orderId/messages');
    final list = (response.data['data'] as List?) ?? const [];
    return list
        .map((e) => ChatMessageModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<ChatMessageModel> sendMessage({
    required String orderId,
    required String message,
  }) async {
    final response = await _api.dio.post(
      '/chat/$orderId/messages',
      data: {'message': message},
    );
    return ChatMessageModel.fromJson(
      response.data['data'] as Map<String, dynamic>,
    );
  }

  Future<int> getUnreadCount(String orderId) async {
    final response = await _api.dio.get(
      '/chat/$orderId/unread-count',
    );
    return (response.data['data']['count'] as num?)?.toInt() ?? 0;
  }
}