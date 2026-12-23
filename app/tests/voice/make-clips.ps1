# Generates only fictional speech. Never opens an input or audio playback device.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$clips = @(
    'tomorrow|Zira|Show tomorrow.',
    'week|David|Show this week.',
    "dinner|Zira|What's for dinner tonight?",
    'chores|David|What chores are left today?',
    'add|Zira|Add milk to groceries.',
    'put|David|Put milk on the shopping list.',
    'finish|Zira|Mark feed the fish complete.',
    'yes|David|Yes, confirm.',
    'cancel|Zira|Cancel.',
    'other|David|The flowers in the garden are blue.',
    'wake|Zira|Hey Calendar.',
    'quiet|Zira|'
)
$format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(
    16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
    [System.Speech.AudioFormat.AudioChannel]::Mono)
foreach ($clip in $clips) {
    $name, $actor, $words = $clip.Split('|')
    $voice = [System.Speech.Synthesis.SpeechSynthesizer]::new()
    try {
        $voice.SelectVoice("Microsoft $actor Desktop")
        $voice.Rate = -1
        $voice.SetOutputToWaveFile((Join-Path $PSScriptRoot ($name + '.wav')), $format)
        $speech = [System.Speech.Synthesis.PromptBuilder]::new()
        $speech.AppendBreak([TimeSpan]::FromMilliseconds(180))
        if ($words) { $speech.AppendText($words) }
        $speech.AppendBreak([TimeSpan]::FromMilliseconds(650))
        $voice.Speak($speech)
    } finally { $voice.Dispose() }
}
