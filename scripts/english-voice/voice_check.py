"""作った音声が、見本と同じ人の声に聞こえるかを調べる。

同じ見本から作っても、たまに別の人のような声になる。男の子の「I'm great!」が声Aに近い
低い声になり、Kimiが気づいた（2026-12-28）。音声AIが声の特徴を読み取る部分を使って、
どの見本に近いかを比べる。
"""
import librosa
import numpy as np
import torch

from recordings import ROOT, settings

RATE = 24000
MARGIN = .1  # 目的の声が、ほかの声よりこれだけ近ければ合格


class VoiceCheck:
    def __init__(self, model):
        self.model = model
        groups = {}
        for name, voice in settings["voices"].items():
            sound = librosa.load(ROOT / voice["reference"], sr=RATE)[0]
            # 見本はどれも同じ文なので、1.5秒ずつの平均を比べれば、言葉ではなく声の違いが残る。
            groups[name] = torch.stack([self.feature(sound[i:i + RATE * 3 // 2])
                                        for i in range(0, len(sound) - RATE, RATE // 2)])
        centers = {name: group.mean(0) for name, group in groups.items()}
        self.middle = torch.stack(list(centers.values())).mean(0)
        self.spread = torch.cat([group - centers[name] for name, group in groups.items()]).std(0) + 1e-4
        self.centers = {name: (center - self.middle) / self.spread for name, center in centers.items()}

    def feature(self, sound):
        sound = librosa.effects.trim(sound, top_db=35)[0]
        sound = np.tile(sound, -(-RATE * 2 // len(sound)))
        found = self.model.model.extract_speaker_embedding(sound, RATE).float().flatten()
        return found / found.norm()

    def margin(self, sound, name):
        """目的の声への近さから、ほかの声で最も近いものへの近さを引いた値。"""
        found = (self.feature(np.asarray(sound, np.float32)) - self.middle) / self.spread
        near = {other: float(torch.nn.functional.cosine_similarity(found, center, dim=0))
                for other, center in self.centers.items()}
        return near.pop(name) - max(near.values())
