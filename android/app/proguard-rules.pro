-keep class com.rustify.app.bridge.RustCore { *; }
-keep class com.rustify.app.model.** { *; }
-keepattributes JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-dontwarn java.lang.invoke.StringConcatFactory

# GeckoView calls into its Java side from native code and by reflection.
-keep class org.mozilla.** { *; }
-dontwarn org.mozilla.**
# GeckoView reads its config file through SnakeYAML, which works by reflection.
-keep class org.yaml.snakeyaml.** { *; }
-dontwarn java.beans.**
