# Deaf Navi のVPS外バックアップ

本番の2つのSQLiteデータベースと登録済み記事画像を、暗号化したままPCと個人のマイドライブへ保管する。復号鍵と取得元確認用の受領記録はWindowsの本人プロファイルにある。VPSが失われても、復元にはこのPC上のツールだけを使用する。

## 復元

1. ドライブから取り戻すときは、個人用「Deaf Navi 非公開バックアップ」で復元したい `snapshot-….cms` をダウンロードする。元のファイル名を保つ。PCから戻す場合は `%LOCALAPPDATA%\DeafNavi\OffsiteVault\store` のファイルを選ぶ。
2. 鍵を登録したWindowsユーザーでPowerShellを開き、次を実行する。ファイルを選ぶダイアログで暗号化済みファイルを指定する。

```powershell
$vault = Join-Path $env:LOCALAPPDATA 'DeafNavi\OffsiteVault'
Add-Type -AssemblyName System.Windows.Forms
$file = New-Object System.Windows.Forms.OpenFileDialog
$file.Filter = '暗号化バックアップ (*.cms)|*.cms'
if ($file.ShowDialog() -eq 'OK') {
    py -3 -I "$vault\bin\client.py" restore $file.FileName --keep
}
```

3. SHA-256と暗号認証、内容のハッシュ、SQLite整合性・外部キー・登録画像を確認した後、`%LOCALAPPDATA%\DeafNavi\OffsiteVault\restored` の新しい専用フォルダーに結果が残る。`--keep` を外すと検証後に一時ファイルを消す。新しい各世代の定期取得でも、ドライブに配置する前に同じ復元検証を実行する。
4. 復元した管理IDは停止し、旧セッション・パスキー・復旧情報を失効させてある。新しいサーバーへの公開は、権限と本人確認、パスワード再発行・パスキー再登録、通知の未送信キュー、メール設定を確認してから行う。サイト本体はDeaf Naviのソース管理から再配置する。

## 保存スケジュールと保管範囲

VPSで日本時間04:45に検証済みスナップショットを作成し、05:05に暗号化する。Windowsの `Deaf Navi Offsite Backup` タスクが毎日05:20とログオン時、実行時刻を過ぎた起動時に取得する。VPSは直近30世代を転送待ちとして保持する。PCとドライブには新しい順に10世代を残す。毎月1日（日本時間）に前月の最終取得分を月次バックアップとして確定し、過去12か月分を残す。重複を除き各保存先で最大22世代となる。最新の両方の実復元が成功した場合のみ期限外の暗号文を整理する。PC起動・本人のログオン・ネットワークが必要で、Google Drive for desktopの同期完了後にクラウドに届く。整理の条件と手順は同じフォルダーの `RETENTION.md` にある。

`last-pull.json` はPC取得と同期フォルダーへの配置の記録。`last-status.json` に直近の成功・失敗を記録し、失敗時は同じPCの利用者に通知する。タスクは失敗すると15分おきに最大3回再試行する。`receipts` には取得元を照合した世代のハッシュがある。クラウド側の実在はドライブで確認できる。ドライブには復号鍵を保存しない。WindowsプロファイルとDPAPI鍵が失われるとドライブの暗号文は復号できない。OS・メール資格情報・サイトのアクセスログはこのバックアップの対象外。

## 元VPSが停止したとき

復元コマンドはVPS、SSH、Google、GitHubに接続しない。ドライブからの再ダウンロードにはGoogleアカウントでログインする。暗号文は元の名前で受領記録と照合する。別VPSを用意した場合は、既存の信頼済みSSHホスト鍵を無条件に置き換えず、ホスティング管理画面など別経路で新しいホスト鍵を照合する。同じWindowsユーザーの公開証明書と転送用公開鍵で新サーバーを構成できる。
