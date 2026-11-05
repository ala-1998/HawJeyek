import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';

import '../network/api_service.dart';

class UploadService {
  final ApiService _api = ApiService();
  final ImagePicker _picker = ImagePicker();

  /// Ouvre le picker et retourne le fichier choisi
  Future<File?> pickImage({bool fromCamera = false}) async {
    final picked = await _picker.pickImage(
      source: fromCamera ? ImageSource.camera : ImageSource.gallery,
      imageQuality: 80,
      maxWidth: 1200,
      maxHeight: 1200,
    );
    if (picked == null) return null;
    return File(picked.path);
  }

  /// Upload vers /api/upload et retourne l'URL Cloudinary
  Future<String?> uploadImage(File file) async {
    try {
      final formData = FormData.fromMap({
        'image': await MultipartFile.fromFile(
          file.path,
          filename: file.path.split('/').last,
        ),
      });

      final response = await _api.dio.post(
        '/upload',
        data: formData,
        options: Options(
          contentType: 'multipart/form-data',
        ),
      );

      return response.data['data']['url'] as String?;
    } catch (e) {
      debugPrint('Upload error: $e');
      return null;
    }
  }
}