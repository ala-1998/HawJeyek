import 'package:flutter/foundation.dart';

import '../../../../core/network/socket_service.dart';
import '../../../auth/presentation/providers/auth_provider.dart';
import '../../data/models/chat_message_model.dart';
import '../../data/repositories/chat_repository.dart';

class ChatProvider extends ChangeNotifier {
  ChatProvider({required this.orderId, required this.authProvider}) {
    _attachListener();
    loadMessages();
  }

  final String orderId;
  final AuthProvider authProvider;
  final ChatRepository _repository = ChatRepository();
  final SocketService _socket = SocketService.instance;

  List<ChatMessageModel> _messages = const [];
  bool _loading = true;
  bool _sending = false;
  String? _error;
  bool _disposed = false;

  List<ChatMessageModel> get messages => _messages;
  bool get loading => _loading;
  bool get sending => _sending;
  String? get error => _error;

  // ✅ Utiliser le RÔLE (fiable) plutôt que l'ID (peut être null)
  String get myRole => authProvider.user?.role ?? '';
  String get myId => authProvider.user?.id ?? '';

  // ---------- Chargement ----------

  Future<void> loadMessages() async {
    _loading = true;
    _error = null;
    notifyListeners();

    try {
      final data = await _repository.fetchMessages(orderId);
      if (_disposed) return;
      _messages = data;
      _loading = false;
      notifyListeners();
    } catch (e) {
      if (_disposed) return;
      _error = e.toString();
      _loading = false;
      notifyListeners();
    }
  }

  // ---------- Envoi ----------

  Future<bool> sendMessage(String text) async {
    if (text.trim().isEmpty) return false;

    _sending = true;
    notifyListeners();

    try {
      final msg = await _repository.sendMessage(
        orderId: orderId,
        message: text.trim(),
      );

      if (_disposed) return true;

      // Évite les doublons
      if (!_messages.any((m) => m.id == msg.id)) {
        _messages = [..._messages, msg];
      }
      _sending = false;
      notifyListeners();
      return true;
    } catch (e) {
      if (_disposed) return false;
      _sending = false;
      _error = e.toString();
      notifyListeners();
      return false;
    }
  }

  // ---------- Socket ----------

  void _attachListener() {
    _socket.socket?.on('connect', _joinChatRoom);
    _joinChatRoom(null);
    _socket.socket?.on('chat_message', (data) {
      try {
        final map = Map<String, dynamic>.from(data as Map);
        if (map['orderId']?.toString() != orderId) return;

        final msg = ChatMessageModel.fromJson(map);

        if (_disposed) return;

        // Évite les doublons
        if (_messages.any((m) => m.id == msg.id)) return;

        _messages = [..._messages, msg];
        notifyListeners();
      } catch (_) {}
    });
  }

  void _joinChatRoom(dynamic _) {
    _socket.socket?.emit('join_chat_room', {
      'conversationType': 'order',
      'conversationId': orderId,
    });
  }

  @override
  void dispose() {
    _disposed = true;
    _socket.socket?.off('connect', _joinChatRoom);
    _socket.socket?.emit('leave_chat_room', {
      'conversationType': 'order',
      'conversationId': orderId,
    });
    _socket.socket?.off('chat_message');
    super.dispose();
  }
}
