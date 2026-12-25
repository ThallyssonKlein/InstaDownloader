package com.instadownloader

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Environment
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray

class MediaDownloaderModule(context: ReactApplicationContext) : NativeMediaDownloaderSpec(context) {

  private val manager: DownloadManager
    get() = reactApplicationContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager

  override fun enqueue(url: String, fileName: String, mimeType: String, promise: Promise) {
    try {
      val request =
          DownloadManager.Request(Uri.parse(url))
              .setTitle(fileName)
              .setMimeType(mimeType)
              .setNotificationVisibility(
                  DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
              // DCIM/<album> is where camera-roll saves albums, so the gallery
              // keeps a single "InstaDownloader" album.
              .setDestinationInExternalPublicDir(
                  Environment.DIRECTORY_DCIM, "InstaDownloader/$fileName")
      // Android 10+ always indexes public files; older versions need to be asked.
      @Suppress("DEPRECATION") request.allowScanningByMediaScanner()
      promise.resolve(manager.enqueue(request).toDouble())
    } catch (e: Exception) {
      promise.reject("E_DOWNLOAD", e.message, e)
    }
  }

  override fun query(ids: ReadableArray, promise: Promise) {
    try {
      val result = Arguments.createArray()
      val wanted = LongArray(ids.size()) { ids.getDouble(it).toLong() }
      // An empty id filter would return every download of the app.
      if (wanted.isNotEmpty()) {
        manager.query(DownloadManager.Query().setFilterById(*wanted))?.use { cursor ->
          fun long(column: String) = cursor.getLong(cursor.getColumnIndexOrThrow(column))
          while (cursor.moveToNext()) {
            val status =
                when (long(DownloadManager.COLUMN_STATUS).toInt()) {
                  DownloadManager.STATUS_PENDING -> "pending"
                  DownloadManager.STATUS_RUNNING -> "running"
                  DownloadManager.STATUS_PAUSED -> "paused"
                  DownloadManager.STATUS_SUCCESSFUL -> "successful"
                  else -> "failed"
                }
            result.pushMap(
                Arguments.createMap().apply {
                  putDouble("id", long(DownloadManager.COLUMN_ID).toDouble())
                  putString("status", status)
                  putDouble(
                      "bytes",
                      long(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR).toDouble())
                  putDouble("total", long(DownloadManager.COLUMN_TOTAL_SIZE_BYTES).toDouble())
                  putDouble("reason", long(DownloadManager.COLUMN_REASON).toDouble())
                })
          }
        }
      }
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("E_DOWNLOAD", e.message, e)
    }
  }
}
