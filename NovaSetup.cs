using Microsoft.Win32;
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

internal static class NovaSetup
{
    private const string Version = "0.10.0";
    private const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\Nova";
    private const string ManifestName = ".nova-install-manifest.txt";

    [STAThread]
    private static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        string root = Path.GetFullPath(AppDomain.CurrentDomain.BaseDirectory).TrimEnd(Path.DirectorySeparatorChar);
        if (args.Length > 0 && String.Equals(args[0], "--uninstall", StringComparison.OrdinalIgnoreCase))
        {
            Application.Run(new UninstallerWizard(root));
            return 0;
        }
        Application.Run(new InstallerWizard(root));
        return 0;
    }

    private sealed class NodeCheck
    {
        public bool Available;
        public string Message;
    }

    private sealed class InstallerWizard : Form
    {
        private readonly string sourceRoot;
        private string installRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Nova");
        private bool addToPath = true;
        private bool startMenuShortcut = true;
        private bool desktopShortcut;
        private bool launchAfterInstall = true;
        private bool openGuide;
        private int page;
        private NodeCheck nodeCheck;
        private Panel stepPanel;
        private Panel bodyPanel;
        private Button backButton;
        private Button nextButton;
        private Button cancelButton;
        private TextBox pathBox;
        private CheckBox pathCheck;
        private CheckBox startCheck;
        private CheckBox desktopCheck;
        private CheckBox launchCheck;
        private CheckBox guideCheck;
        private ProgressBar progress;
        private Label progressText;

        public InstallerWizard(string source)
        {
            sourceRoot = Path.GetFullPath(source).TrimEnd(Path.DirectorySeparatorChar);
            Text = "Installation de Nova";
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(760, 500);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = true;
            BackColor = Color.White;
            Font = new Font("Segoe UI", 9f);
            Icon = SystemIcons.Application;

            Panel header = new Panel();
            header.Location = new Point(0, 0); header.Size = new Size(760, 82); header.BackColor = Color.FromArgb(0, 94, 184);
            Controls.Add(header);
            Label title = new Label();
            title.Text = "NOVA SETUP"; title.Location = new Point(24, 15); title.Size = new Size(330, 32);
            title.ForeColor = Color.White; title.Font = new Font("Segoe UI", 19f, FontStyle.Bold); header.Controls.Add(title);
            Label subtitle = new Label();
            subtitle.Text = "Assistant d installation - version " + Version; subtitle.Location = new Point(27, 49); subtitle.Size = new Size(500, 22);
            subtitle.ForeColor = Color.FromArgb(225, 238, 250); subtitle.Font = new Font("Segoe UI", 9f); header.Controls.Add(subtitle);

            stepPanel = new Panel(); stepPanel.Location = new Point(16, 100); stepPanel.Size = new Size(185, 330); stepPanel.BackColor = Color.FromArgb(245, 247, 250); Controls.Add(stepPanel);
            bodyPanel = new Panel(); bodyPanel.Location = new Point(214, 100); bodyPanel.Size = new Size(530, 330); bodyPanel.BackColor = Color.White; Controls.Add(bodyPanel);

            Panel footer = new Panel(); footer.Location = new Point(0, 444); footer.Size = new Size(760, 56); footer.BackColor = Color.FromArgb(245, 247, 250); Controls.Add(footer);
            backButton = new Button(); backButton.Text = "< Precedent"; backButton.Location = new Point(410, 12); backButton.Size = new Size(95, 32); footer.Controls.Add(backButton);
            nextButton = new Button(); nextButton.Text = "Suivant >"; nextButton.Location = new Point(515, 12); nextButton.Size = new Size(105, 32);
            nextButton.BackColor = Color.FromArgb(0, 94, 184); nextButton.ForeColor = Color.White; nextButton.FlatStyle = FlatStyle.Flat; footer.Controls.Add(nextButton);
            cancelButton = new Button(); cancelButton.Text = "Annuler"; cancelButton.Location = new Point(630, 12); cancelButton.Size = new Size(100, 32); footer.Controls.Add(cancelButton);
            AcceptButton = nextButton; CancelButton = cancelButton;

            backButton.Click += delegate { if (page > 0 && page < 4) ShowPage(page - 1); };
            cancelButton.Click += delegate { CancelWizard(); };
            nextButton.Click += delegate { Advance(); };
            ShowPage(0);
        }

        private Label AddLabel(string text, int x, int y, int width, int height, float size, bool bold)
        {
            Label label = new Label(); label.Text = text; label.Location = new Point(x, y); label.Size = new Size(width, height);
            label.Font = new Font("Segoe UI", size, bold ? FontStyle.Bold : FontStyle.Regular); label.ForeColor = Color.FromArgb(45, 54, 68);
            bodyPanel.Controls.Add(label); return label;
        }

        private Button AddBodyButton(string text, int x, int y, int width, EventHandler action)
        {
            Button button = new Button(); button.Text = text; button.Location = new Point(x, y); button.Size = new Size(width, 34); button.Font = new Font("Segoe UI", 9f);
            button.Click += action; bodyPanel.Controls.Add(button); return button;
        }

        private void ShowPage(int newPage)
        {
            page = newPage; bodyPanel.Controls.Clear(); stepPanel.Controls.Clear();
            string[] steps = { "Bienvenue", "Dossier", "Options", "Installation", "Termine" };
            int active = page >= 5 ? 4 : page >= 3 ? 3 : page;
            for (int i = 0; i < steps.Length; i++)
            {
                Label step = new Label(); step.Text = (i + 1) + ".  " + steps[i]; step.Location = new Point(16, 24 + i * 43); step.Size = new Size(160, 32);
                step.Font = new Font("Segoe UI", 9f, i == active ? FontStyle.Bold : FontStyle.Regular);
                step.ForeColor = i == active ? Color.FromArgb(0, 94, 184) : Color.FromArgb(90, 100, 112); stepPanel.Controls.Add(step);
            }

            if (page == 0)
            {
                AddLabel("Bienvenue dans l installation de Nova", 20, 18, 500, 36, 18f, true);
                AddLabel("Cet assistant va installer Nova pour ton compte Windows, ajouter la commande nova et creer les raccourcis choisis.", 20, 66, 492, 58, 10f, false);
                nodeCheck = CheckNode();
                Label status = AddLabel(nodeCheck.Message, 20, 142, 492, 60, 11f, true);
                status.ForeColor = nodeCheck.Available ? Color.FromArgb(0, 120, 70) : Color.FromArgb(180, 55, 45);
                AddBodyButton("Telecharger Node.js", 20, 222, 170, delegate { OpenUrl("https://nodejs.org/en/download"); });
                AddBodyButton("Verifier a nouveau", 205, 222, 160, delegate { ShowPage(0); });
                AddLabel("Node.js 22 ou plus recent est necessaire. Cette installation ne demande pas les droits administrateur.", 20, 278, 492, 48, 9f, false);
            }
            else if (page == 1)
            {
                AddLabel("Choisir le dossier d installation", 20, 18, 500, 36, 18f, true);
                AddLabel("Nova sera installe dans ton profil Windows. Tu peux changer cet emplacement.", 20, 66, 492, 48, 10f, false);
                AddLabel("Dossier :", 20, 132, 80, 28, 10f, true);
                pathBox = new TextBox(); pathBox.Text = installRoot; pathBox.Location = new Point(20, 162); pathBox.Size = new Size(390, 28); pathBox.Font = new Font("Segoe UI", 9f); bodyPanel.Controls.Add(pathBox);
                AddBodyButton("Parcourir...", 420, 159, 92, delegate
                {
                    using (FolderBrowserDialog dialog = new FolderBrowserDialog())
                    {
                        dialog.Description = "Choisis le dossier de Nova"; dialog.SelectedPath = pathBox.Text;
                        if (dialog.ShowDialog(this) == DialogResult.OK) pathBox.Text = dialog.SelectedPath;
                    }
                });
                AddLabel("Le dossier sera cree s il n existe pas. Les fichiers personnels non geres par Nova seront conserves.", 20, 214, 492, 62, 9f, false);
            }
            else if (page == 2)
            {
                AddLabel("Options d installation", 20, 18, 500, 36, 18f, true);
                AddLabel("Choisis comment tu veux acceder a Nova.", 20, 66, 492, 36, 10f, false);
                pathCheck = new CheckBox(); pathCheck.Text = "Ajouter nova au PATH utilisateur (recommande)"; pathCheck.Checked = addToPath; pathCheck.Location = new Point(20, 118); pathCheck.Size = new Size(470, 32); pathCheck.Font = new Font("Segoe UI", 10f); bodyPanel.Controls.Add(pathCheck);
                startCheck = new CheckBox(); startCheck.Text = "Creer un raccourci dans le menu Demarrer"; startCheck.Checked = startMenuShortcut; startCheck.Location = new Point(20, 164); startCheck.Size = new Size(470, 32); startCheck.Font = new Font("Segoe UI", 10f); bodyPanel.Controls.Add(startCheck);
                desktopCheck = new CheckBox(); desktopCheck.Text = "Creer aussi un raccourci sur le Bureau"; desktopCheck.Checked = desktopShortcut; desktopCheck.Location = new Point(20, 210); desktopCheck.Size = new Size(470, 32); desktopCheck.Font = new Font("Segoe UI", 10f); bodyPanel.Controls.Add(desktopCheck);
                AddLabel("Les options s appliquent seulement a ton compte Windows.", 20, 270, 492, 28, 9f, false);
            }
            else if (page == 3)
            {
                AddLabel("Pret a installer Nova", 20, 18, 500, 36, 18f, true);
                AddLabel("Verifie les reglages avant de commencer.", 20, 66, 492, 32, 10f, false);
                string pathText = addToPath ? "La commande nova sera ajoutee au PATH." : "Le PATH ne sera pas modifie.";
                string startText = startMenuShortcut ? "Un raccourci sera ajoute au menu Demarrer." : "Pas de raccourci dans le menu Demarrer.";
                string desktopText = desktopShortcut ? "Un raccourci sera ajoute au Bureau." : "Pas de raccourci sur le Bureau.";
                AddLabel("Dossier :\r\n" + installRoot + "\r\n\r\n" + pathText + "\r\n" + startText + "\r\n" + desktopText, 20, 116, 492, 170, 10f, false);
                AddLabel("Clique sur Installer pour copier les fichiers Nova.", 20, 292, 492, 30, 9f, false);
            }
            else if (page == 4)
            {
                AddLabel("Installation en cours", 20, 18, 500, 36, 18f, true);
                AddLabel("Patiente pendant la copie des fichiers et la configuration.", 20, 66, 492, 34, 10f, false);
                progress = new ProgressBar(); progress.Location = new Point(20, 126); progress.Size = new Size(492, 24); progress.Minimum = 0; progress.Maximum = 100; bodyPanel.Controls.Add(progress);
                progressText = AddLabel("Preparation...", 20, 166, 492, 50, 10f, false);
            }
            else
            {
                AddLabel("Nova est installe !", 20, 18, 500, 36, 18f, true);
                AddLabel("Nova a ete installe dans :\r\n" + installRoot, 20, 72, 492, 60, 10f, false);
                AddLabel(addToPath ? "Ferme puis rouvre les terminaux deja ouverts. Ensuite, nova sera disponible depuis tous les dossiers." : "Tu as choisi de ne pas modifier le PATH. Utilise le raccourci Nova ou nova.cmd dans le dossier installe.", 20, 144, 492, 60, 10f, true);
                launchCheck = new CheckBox(); launchCheck.Text = "Ouvrir le lanceur Nova maintenant"; launchCheck.Checked = launchAfterInstall; launchCheck.Location = new Point(20, 225); launchCheck.Size = new Size(450, 30); launchCheck.Font = new Font("Segoe UI", 10f); bodyPanel.Controls.Add(launchCheck);
                guideCheck = new CheckBox(); guideCheck.Text = "Ouvrir le guide README.txt"; guideCheck.Checked = openGuide; guideCheck.Location = new Point(20, 264); guideCheck.Size = new Size(450, 30); guideCheck.Font = new Font("Segoe UI", 10f); bodyPanel.Controls.Add(guideCheck);
            }

            backButton.Enabled = page > 0 && page < 4; backButton.Visible = page > 0 && page < 4;
            nextButton.Visible = page != 4; cancelButton.Visible = true;
            nextButton.Text = page == 5 ? "Terminer" : page == 3 ? "Installer" : "Suivant >";
            cancelButton.Text = page == 5 ? "Fermer" : "Annuler";
            nextButton.Enabled = !(page == 0 && nodeCheck != null && !nodeCheck.Available);
        }

        private void CancelWizard()
        {
            if (page == 5) { Close(); return; }
            DialogResult answer = MessageBox.Show(this, "Veux-tu vraiment quitter l installation ?", "Installation Nova", MessageBoxButtons.YesNo, MessageBoxIcon.Question);
            if (answer == DialogResult.Yes) Close();
        }

        private void Advance()
        {
            try
            {
                if (page == 0)
                {
                    nodeCheck = CheckNode();
                    if (!nodeCheck.Available) { MessageBox.Show(this, nodeCheck.Message, "Node.js requis", MessageBoxButtons.OK, MessageBoxIcon.Warning); ShowPage(0); return; }
                    ShowPage(1); return;
                }
                if (page == 1)
                {
                    string selected = Path.GetFullPath(pathBox.Text.Trim()).TrimEnd(Path.DirectorySeparatorChar);
                    string source = sourceRoot.TrimEnd(Path.DirectorySeparatorChar);
                    string driveRoot = Path.GetPathRoot(selected).TrimEnd(Path.DirectorySeparatorChar);
                    if (String.Equals(selected, driveRoot, StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException("Choisis un dossier qui n est pas la racine d un disque.");
                    if (String.Equals(selected, source, StringComparison.OrdinalIgnoreCase) || IsInside(selected, source) || IsInside(source, selected)) throw new InvalidOperationException("Le dossier d installation ne peut pas etre le dossier source de Nova ni l un de ses parents ou sous-dossiers.");
                    installRoot = selected; ShowPage(2); return;
                }
                if (page == 2)
                {
                    addToPath = pathCheck.Checked; startMenuShortcut = startCheck.Checked; desktopShortcut = desktopCheck.Checked; ShowPage(3); return;
                }
                if (page == 3)
                {
                    ShowPage(4); Refresh(); Application.DoEvents();
                    if (InstallNova()) ShowPage(5); else ShowPage(3);
                    return;
                }
                if (page == 5)
                {
                    launchAfterInstall = launchCheck.Checked; openGuide = guideCheck.Checked; Close();
                    if (openGuide) StartProcess("notepad.exe", Quote(Path.Combine(installRoot, "README.txt")), installRoot);
                    if (launchAfterInstall) StartProcess(Path.Combine(installRoot, "Lancer Nova.cmd"), "", installRoot);
                }
            }
            catch (Exception ex) { MessageBox.Show(this, ex.Message, "Installation Nova", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private bool InstallNova()
        {
            cancelButton.Enabled = false; backButton.Enabled = false; nextButton.Visible = false; ControlBox = false;
            try
            {
                string[] rootFiles = { "nova.mjs", "nova.cmd", "Lancer Nova.cmd", "README.txt", "COMMANDES.txt", "CHANGELOG.txt", "package.json", "Desinstaller Nova.cmd" };
                List<string> files = new List<string>();
                foreach (string name in rootFiles)
                {
                    string path = Path.Combine(sourceRoot, name);
                    if (!File.Exists(path)) throw new FileNotFoundException("Fichier manquant dans le dossier Nova : " + name, path);
                    files.Add(path);
                }
                string setupSource = Path.Combine(sourceRoot, "Installer Nova.exe");
                if (!File.Exists(setupSource)) throw new FileNotFoundException("Installer Nova.exe est absent du dossier source.", setupSource);
                files.Add(setupSource);
                string sourceExamples = Path.Combine(sourceRoot, "examples");
                if (!Directory.Exists(sourceExamples)) throw new DirectoryNotFoundException("Le dossier examples est absent du dossier source.");
                foreach (string file in Directory.GetFiles(sourceExamples, "*", SearchOption.AllDirectories)) files.Add(file);

                Directory.CreateDirectory(installRoot);
                List<string> owned = new List<string>();
                int total = files.Count + 4, completed = 0;
                foreach (string file in files)
                {
                    string relative = file.StartsWith(sourceExamples + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)
                        ? Path.Combine("examples", file.Substring(sourceExamples.Length + 1))
                        : Path.GetFileName(file) == "Installer Nova.exe" ? "NovaSetup.exe" : Path.GetFileName(file);
                    string destination = Path.Combine(installRoot, relative);
                    Directory.CreateDirectory(Path.GetDirectoryName(destination));
                    File.Copy(file, destination, true); owned.Add(relative);
                    completed++; UpdateProgress(completed, total, "Copie de " + relative);
                }

                UpdateProgress(++completed, total, "Configuration du PATH utilisateur...");
                SetUserPath(installRoot, addToPath);
                string launcher = Path.Combine(installRoot, "Lancer Nova.cmd");
                if (startMenuShortcut) CreateShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Nova", "Nova.lnk"), launcher, installRoot);
                if (desktopShortcut) CreateShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Desktop), "Nova.lnk"), launcher, installRoot);
                UpdateProgress(++completed, total, "Creation des raccourcis...");
                string manifest = Path.Combine(installRoot, ManifestName);
                owned.Add(ManifestName);
                File.WriteAllLines(manifest, MakeManifest(installRoot, owned), new UTF8Encoding(true));
                RegisterUninstaller(installRoot);
                UpdateProgress(total, total, "Installation terminee.");
                cancelButton.Enabled = true; ControlBox = true;
                return true;
            }
            catch (Exception ex)
            {
                cancelButton.Enabled = true; ControlBox = true;
                MessageBox.Show(this, "L installation n a pas pu se terminer.\r\n\r\n" + ex.Message, "Installation Nova", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return false;
            }
        }

        private void UpdateProgress(int completed, int total, string detail)
        {
            progress.Value = Math.Max(0, Math.Min(100, (int)(100.0 * completed / total)));
            progressText.Text = detail; Application.DoEvents();
        }
    }

    private sealed class UninstallResult
    {
        public bool Complete;
        public List<string> PendingFiles = new List<string>();
        public List<string> Warnings = new List<string>();
    }

    private sealed class UninstallerWizard : Form
    {
        private readonly string installRoot;
        private string[] manifestLines;
        private string manifestProblem;
        private int page;
        private Panel stepPanel;
        private Panel bodyPanel;
        private Button backButton;
        private Button nextButton;
        private Button cancelButton;
        private CheckBox confirmCheck;
        private ProgressBar progress;
        private Label progressText;
        private UninstallResult result;
        private string unexpectedProblem;

        public UninstallerWizard(string directory)
        {
            installRoot = Path.GetFullPath(directory).TrimEnd(Path.DirectorySeparatorChar);
            try { manifestLines = ReadInstallManifest(installRoot); }
            catch (Exception ex) { manifestProblem = ex.Message; }
            Text = "Desinstallation de Nova";
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(760, 500);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false; MinimizeBox = true;
            BackColor = Color.White; Font = new Font("Segoe UI", 9f); Icon = SystemIcons.Application;

            Panel header = new Panel(); header.Location = new Point(0, 0); header.Size = new Size(760, 82); header.BackColor = Color.FromArgb(0, 94, 184); Controls.Add(header);
            Label title = new Label(); title.Text = "NOVA UNINSTALL"; title.Location = new Point(24, 15); title.Size = new Size(370, 32); title.Font = new Font("Segoe UI", 16f, FontStyle.Bold); title.ForeColor = Color.White; header.Controls.Add(title);
            Label subtitle = new Label(); subtitle.Text = "Assistant de desinstallation"; subtitle.Location = new Point(26, 48); subtitle.Size = new Size(390, 22); subtitle.Font = new Font("Segoe UI", 9f); subtitle.ForeColor = Color.White; header.Controls.Add(subtitle);

            stepPanel = new Panel(); stepPanel.Location = new Point(0, 82); stepPanel.Size = new Size(200, 362); stepPanel.BackColor = Color.FromArgb(245, 247, 250); Controls.Add(stepPanel);
            bodyPanel = new Panel(); bodyPanel.Location = new Point(214, 100); bodyPanel.Size = new Size(530, 330); bodyPanel.BackColor = Color.White; Controls.Add(bodyPanel);
            Panel footer = new Panel(); footer.Location = new Point(0, 444); footer.Size = new Size(760, 56); footer.BackColor = Color.FromArgb(245, 247, 250); Controls.Add(footer);
            backButton = new Button(); backButton.Text = "< Precedent"; backButton.Location = new Point(410, 12); backButton.Size = new Size(95, 32); footer.Controls.Add(backButton);
            nextButton = new Button(); nextButton.Text = "Suivant >"; nextButton.Location = new Point(515, 12); nextButton.Size = new Size(105, 32); nextButton.BackColor = Color.FromArgb(0, 94, 184); nextButton.ForeColor = Color.White; nextButton.FlatStyle = FlatStyle.Flat; footer.Controls.Add(nextButton);
            cancelButton = new Button(); cancelButton.Text = "Annuler"; cancelButton.Location = new Point(630, 12); cancelButton.Size = new Size(100, 32); footer.Controls.Add(cancelButton);
            AcceptButton = nextButton; CancelButton = cancelButton;
            backButton.Click += delegate { if (page == 1) ShowPage(0); };
            nextButton.Click += delegate { Advance(); };
            cancelButton.Click += delegate { CancelWizard(); };
            ShowPage(0);
        }

        private Label AddLabel(string text, int x, int y, int width, int height, float size, bool bold)
        {
            Label label = new Label(); label.Text = text; label.Location = new Point(x, y); label.Size = new Size(width, height);
            label.Font = new Font("Segoe UI", size, bold ? FontStyle.Bold : FontStyle.Regular); label.ForeColor = Color.FromArgb(45, 54, 68); bodyPanel.Controls.Add(label); return label;
        }

        private void ShowPage(int newPage)
        {
            page = newPage; bodyPanel.Controls.Clear(); stepPanel.Controls.Clear();
            string[] steps = { "Bienvenue", "Confirmation", "Desinstallation", "Termine" };
            for (int i = 0; i < steps.Length; i++)
            {
                Label step = new Label(); step.Text = (i + 1) + ".  " + steps[i]; step.Location = new Point(16, 24 + i * 43); step.Size = new Size(174, 32);
                step.Font = new Font("Segoe UI", 9f, i == page ? FontStyle.Bold : FontStyle.Regular);
                step.ForeColor = i == page ? Color.FromArgb(0, 94, 184) : Color.FromArgb(90, 100, 112); stepPanel.Controls.Add(step);
            }
            if (page == 0)
            {
                AddLabel("Bienvenue dans la desinstallation de Nova", 20, 18, 500, 36, 18f, true);
                AddLabel("Nova sera retire de cet ordinateur. Les fichiers personnels et les projets qui ne font pas partie de l'installation seront conserves.", 20, 68, 492, 74, 10f, false);
                AddLabel("Dossier de Nova :\r\n" + installRoot, 20, 158, 492, 58, 10f, true);
                if (manifestProblem != null)
                {
                    Label problem = AddLabel("La liste des fichiers Nova ne peut pas etre verifiee. Aucune suppression ne sera effectuee.\r\n\r\n" + manifestProblem, 20, 226, 492, 86, 9f, true);
                    problem.ForeColor = Color.FromArgb(180, 55, 45);
                }
                else AddLabel("Clique sur Suivant pour examiner la suppression avant de la confirmer.", 20, 244, 492, 42, 9f, false);
            }
            else if (page == 1)
            {
                AddLabel("Confirmer la desinstallation", 20, 18, 500, 36, 18f, true);
                AddLabel("Nova retirera uniquement les fichiers listes dans son manifeste, ses raccourcis et son entree PATH. Les fichiers non geres restent dans le dossier.", 20, 66, 492, 84, 10f, false);
                AddLabel("Dossier concerne :\r\n" + installRoot, 20, 162, 492, 58, 10f, true);
                confirmCheck = new CheckBox(); confirmCheck.Text = "Je confirme la suppression des fichiers de Nova"; confirmCheck.Location = new Point(20, 238); confirmCheck.Size = new Size(470, 32); confirmCheck.Font = new Font("Segoe UI", 10f); bodyPanel.Controls.Add(confirmCheck);
            }
            else if (page == 2)
            {
                AddLabel("Desinstallation en cours", 20, 18, 500, 36, 18f, true);
                AddLabel("Nova retire ses fichiers geres, son entree PATH et ses raccourcis.", 20, 66, 492, 48, 10f, false);
                progress = new ProgressBar(); progress.Location = new Point(20, 126); progress.Size = new Size(492, 24); progress.Minimum = 0; progress.Maximum = 100; bodyPanel.Controls.Add(progress);
                progressText = AddLabel("Preparation...", 20, 166, 492, 70, 10f, false);
            }
            else
            {
                bool complete = result != null && result.Complete;
                AddLabel(complete ? "Nova a ete desinstalle" : "La desinstallation est incomplete", 20, 18, 500, 36, 18f, true);
                string details = complete
                    ? "Nova a ete retire de cet ordinateur. Les fichiers personnels qui ne sont pas geres par Nova restent dans :\r\n" + installRoot
                    : "Certains fichiers n'ont pas pu etre retires. Ferme les programmes Nova, puis relance Desinstaller Nova.cmd pour terminer.\r\n\r\n" + String.Join("\r\n", result == null ? new string[] { unexpectedProblem ?? "Une erreur inconnue est survenue." } : result.PendingFiles.ToArray());
                if (complete && result.Warnings.Count > 0) details += "\r\n\r\nA verifier :\r\n" + String.Join("\r\n", result.Warnings.ToArray());
                if (unexpectedProblem != null) details += "\r\n\r\n" + unexpectedProblem;
                AddLabel(details, 20, 72, 492, 220, 10f, !complete);
            }
            backButton.Visible = page == 1; backButton.Enabled = page == 1;
            nextButton.Visible = page != 2; cancelButton.Visible = page != 2;
            nextButton.Text = page == 1 ? "Desinstaller" : page == 3 ? "Terminer" : "Suivant >";
            cancelButton.Text = page == 3 ? "Fermer" : "Annuler";
            nextButton.Enabled = page == 3 || page == 0 && manifestProblem == null || page == 1 && confirmCheck != null && confirmCheck.Checked;
            if (confirmCheck != null) confirmCheck.CheckedChanged += delegate { if (page == 1) nextButton.Enabled = confirmCheck.Checked; };
        }

        private void Advance()
        {
            if (page == 0) { if (manifestProblem == null) ShowPage(1); return; }
            if (page == 3) { Close(); return; }
            if (page != 1 || confirmCheck == null || !confirmCheck.Checked) return;
            ShowPage(2); ControlBox = false; Refresh(); Application.DoEvents();
            try
            {
                result = PerformUninstall(installRoot, manifestLines, delegate(int completed, int total, string detail)
                {
                    progress.Value = Math.Max(0, Math.Min(100, (int)(100.0 * completed / Math.Max(1, total))));
                    progressText.Text = detail; Application.DoEvents();
                });
            }
            catch (Exception ex) { unexpectedProblem = ex.Message; result = new UninstallResult(); }
            finally { ControlBox = true; }
            ShowPage(3);
        }

        private void CancelWizard()
        {
            if (page == 3) { Close(); return; }
            if (MessageBox.Show(this, "Veux-tu quitter l assistant de desinstallation ?", "Desinstallation Nova", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes) Close();
        }
    }

    private static bool IsInside(string candidate, string parent)
    {
        string prefix = parent.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        return candidate.StartsWith(prefix, StringComparison.OrdinalIgnoreCase);
    }

    private static NodeCheck CheckNode()
    {
        string node = FindNode();
        if (node == null) return new NodeCheck { Available = false, Message = "Node.js est introuvable sur cet ordinateur." };
        try
        {
            ProcessStartInfo start = new ProcessStartInfo(node, "--version");
            start.UseShellExecute = false; start.CreateNoWindow = true; start.RedirectStandardOutput = true; start.RedirectStandardError = true;
            using (Process process = Process.Start(start))
            {
                string output = process.StandardOutput.ReadToEnd().Trim(); process.WaitForExit(4000);
                int major;
                if (!process.HasExited || !output.StartsWith("v", StringComparison.Ordinal) || !Int32.TryParse(output.Substring(1).Split('.')[0], out major))
                    return new NodeCheck { Available = false, Message = "Node.js a ete trouve, mais sa version ne peut pas etre lue." };
                if (major < 22) return new NodeCheck { Available = false, Message = "Node.js " + output + " est trop ancien. Installe Node.js 22 ou plus recent." };
                return new NodeCheck { Available = true, Message = "Node.js " + output + " est detecte. Nova peut etre installe." };
            }
        }
        catch { return new NodeCheck { Available = false, Message = "Node.js a ete trouve, mais n a pas pu etre demarre." }; }
    }

    private static string FindNode()
    {
        string path = Environment.GetEnvironmentVariable("Path") ?? "";
        foreach (string entry in path.Split(Path.PathSeparator))
        {
            if (String.IsNullOrWhiteSpace(entry)) continue;
            try { string candidate = Path.Combine(Environment.ExpandEnvironmentVariables(entry.Trim().Trim('"')), "node.exe"); if (File.Exists(candidate)) return candidate; } catch { }
        }
        string[] roots = { Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), Environment.GetEnvironmentVariable("ProgramFiles(x86)") };
        foreach (string root in roots) if (!String.IsNullOrEmpty(root)) { string candidate = Path.Combine(root, "nodejs", "node.exe"); if (File.Exists(candidate)) return candidate; }
        return null;
    }

    private static void SetUserPath(string directory, bool add)
    {
        string target = Path.GetFullPath(directory).TrimEnd(Path.DirectorySeparatorChar);
        using (RegistryKey key = Registry.CurrentUser.CreateSubKey("Environment"))
        {
            string raw = Convert.ToString(key.GetValue("Path", "", RegistryValueOptions.DoNotExpandEnvironmentNames));
            List<string> entries = new List<string>(); bool present = false;
            foreach (string item in raw.Split(';'))
            {
                string value = item.Trim(); if (value.Length == 0) continue;
                string expanded = Environment.ExpandEnvironmentVariables(value.Trim('"'));
                string normalized; try { normalized = Path.GetFullPath(expanded).TrimEnd(Path.DirectorySeparatorChar); } catch { normalized = expanded.TrimEnd(Path.DirectorySeparatorChar); }
                if (String.Equals(normalized, target, StringComparison.OrdinalIgnoreCase))
                {
                    if (add && !present) { entries.Add(target); present = true; }
                }
                else entries.Add(value);
            }
            if (add && !present) entries.Add(target);
            key.SetValue("Path", String.Join(";", entries.ToArray()), RegistryValueKind.ExpandString);
        }
        if (add)
        {
            string current = Environment.GetEnvironmentVariable("Path") ?? "";
            if (Array.IndexOf(current.Split(Path.PathSeparator), target) < 0) Environment.SetEnvironmentVariable("Path", current.TrimEnd(Path.PathSeparator) + Path.PathSeparator + target);
        }
        IntPtr result;
        SendMessageTimeout(new IntPtr(0xffff), 0x1A, IntPtr.Zero, "Environment", 0x0002, 5000, out result);
    }

    private static void CreateShortcut(string shortcutPath, string target, string workingDirectory)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(shortcutPath));
        Type shellType = Type.GetTypeFromProgID("WScript.Shell");
        if (shellType == null) throw new InvalidOperationException("Windows ne peut pas creer les raccourcis Nova.");
        object shell = Activator.CreateInstance(shellType);
        try
        {
            object shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { shortcutPath });
            Type type = shortcut.GetType();
            type.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { target });
            type.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { workingDirectory });
            type.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { "Lanceur Nova" });
            type.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
            Marshal.FinalReleaseComObject(shortcut);
        }
        finally { Marshal.FinalReleaseComObject(shell); }
    }

    private static void RegisterUninstaller(string directory)
    {
        using (RegistryKey key = Registry.CurrentUser.CreateSubKey(UninstallKey))
        {
            key.SetValue("DisplayName", "Nova"); key.SetValue("DisplayVersion", Version); key.SetValue("Publisher", "Nova Language");
            key.SetValue("InstallLocation", directory);
            key.SetValue("UninstallString", "\"" + Path.Combine(directory, "NovaSetup.exe") + "\" --uninstall");
            key.SetValue("NoModify", 1, RegistryValueKind.DWord); key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
        }
    }

    private static string[] MakeManifest(string directory, List<string> files)
    {
        List<string> lines = new List<string>(); lines.Add("NOVA-INSTALL " + Version); lines.Add(Path.GetFullPath(directory)); lines.AddRange(files); return lines.ToArray();
    }

    private static string[] ReadInstallManifest(string directory)
    {
        string root = Path.GetFullPath(directory).TrimEnd(Path.DirectorySeparatorChar);
        string manifest = Path.Combine(root, ManifestName);
        if (!File.Exists(manifest)) throw new FileNotFoundException("Le manifeste d installation est absent. Pour proteger les fichiers personnels, Nova ne peut pas verifier quoi supprimer.", manifest);
        string[] lines = File.ReadAllLines(manifest, Encoding.UTF8);
        if (lines.Length < 3 || !lines[0].StartsWith("NOVA-INSTALL ", StringComparison.Ordinal) || !String.Equals(Path.GetFullPath(lines[1]).TrimEnd(Path.DirectorySeparatorChar), root, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Le manifeste ne correspond pas au dossier de Nova.");
        string prefix = root + Path.DirectorySeparatorChar;
        for (int i = 2; i < lines.Length; i++)
        {
            string relative = lines[i]; if (String.IsNullOrWhiteSpace(relative) || relative == ManifestName) continue;
            if (Path.IsPathRooted(relative)) throw new InvalidDataException("Le manifeste contient un chemin absolu inattendu.");
            string full = Path.GetFullPath(Path.Combine(root, relative));
            if (!full.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("Le manifeste contient un chemin hors du dossier Nova.");
        }
        return lines;
    }

    private static UninstallResult PerformUninstall(string directory, string[] lines, Action<int, int, string> report)
    {
        string root = Path.GetFullPath(directory).TrimEnd(Path.DirectorySeparatorChar);
        string manifest = Path.Combine(root, ManifestName);
        UninstallResult result = new UninstallResult();
        try { SetUserPath(root, false); } catch (Exception ex) { result.Warnings.Add("Le PATH utilisateur n a pas pu etre nettoye : " + ex.Message); }
        RemoveShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Nova", "Nova.lnk"));
        RemoveShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Desktop), "Nova.lnk"));

        string ownExe = Path.GetFullPath(Assembly.GetExecutingAssembly().Location);
        List<string> owned = new List<string>();
        int total = Math.Max(1, lines.Length - 2), completed = 0;
        for (int i = 2; i < lines.Length; i++)
        {
            string relative = lines[i]; if (String.IsNullOrWhiteSpace(relative) || relative == ManifestName) continue;
            string full = Path.GetFullPath(Path.Combine(root, relative));
            try
            {
                if (!String.Equals(full, ownExe, StringComparison.OrdinalIgnoreCase) && File.Exists(full)) File.Delete(full);
                owned.Add(full);
                report(++completed, total, "Suppression de " + relative);
            }
            catch (Exception ex)
            {
                result.PendingFiles.Add(relative + " (" + ex.Message + ")");
                report(++completed, total, "Impossible de retirer " + relative);
            }
        }

        if (result.PendingFiles.Count > 0) return result;

        try
        {
            using (RegistryKey key = Registry.CurrentUser.OpenSubKey(UninstallKey, true))
            {
                if (key != null)
                {
                    string registered = Convert.ToString(key.GetValue("InstallLocation", ""));
                    if (String.Equals(registered.TrimEnd(Path.DirectorySeparatorChar), root, StringComparison.OrdinalIgnoreCase)) Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false);
                }
            }
        }
        catch (Exception ex) { result.Warnings.Add("L entree Nova dans Applications Windows n a pas pu etre retiree : " + ex.Message); }

        try
        {
            report(total, total, "Finalisation de la desinstallation...");
            List<string> cleanup = new List<string> { "@echo off", "setlocal", "for /l %%i in (1,1,15) do (", "  del /f /q \"" + ownExe + "\" >nul 2>nul", "  if not exist \"" + ownExe + "\" goto clean", "  timeout /t 1 /nobreak >nul", ")", ":clean", "del /f /q \"" + ownExe + "\" >nul 2>nul", "del /f /q \"" + manifest + "\" >nul 2>nul" };
            HashSet<string> directories = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (string file in owned)
            {
                string parent = Path.GetDirectoryName(file);
                while (!String.IsNullOrEmpty(parent) && (parent.Length == root.Length || parent.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)))
                {
                    directories.Add(parent); if (String.Equals(parent, root, StringComparison.OrdinalIgnoreCase)) break; parent = Path.GetDirectoryName(parent);
                }
            }
            List<string> ordered = new List<string>(directories); ordered.Sort(delegate(string a, string b) { return b.Length.CompareTo(a.Length); });
            foreach (string dir in ordered) cleanup.Add("rmdir \"" + dir + "\" >nul 2>nul");
            string tempScript = Path.Combine(Path.GetTempPath(), "NovaCleanup-" + Guid.NewGuid().ToString("N") + ".cmd");
            cleanup.Add("del /f /q \"%~f0\" >nul 2>nul"); File.WriteAllLines(tempScript, cleanup.ToArray(), Encoding.ASCII);
            ProcessStartInfo start = new ProcessStartInfo("cmd.exe", "/c \"" + tempScript + "\""); start.CreateNoWindow = true; start.UseShellExecute = false; start.WindowStyle = ProcessWindowStyle.Hidden; Process.Start(start);
            result.Complete = true;
        }
        catch (Exception ex)
        {
            result.Complete = true;
            result.Warnings.Add("Nova est retire, mais le dernier fichier doit etre supprime manuellement : " + ownExe + " (" + ex.Message + ")");
        }
        return result;
    }

    private static void RemoveShortcut(string path)
    {
        try { if (File.Exists(path)) File.Delete(path); string directory = Path.GetDirectoryName(path); if (Directory.Exists(directory) && Directory.GetFileSystemEntries(directory).Length == 0) Directory.Delete(directory); } catch { }
    }

    private static void OpenUrl(string url)
    {
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
        catch (Exception ex) { MessageBox.Show(ex.Message, "Nova Setup", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
    }

    private static void StartProcess(string file, string args, string workingDirectory)
    {
        ProcessStartInfo start = new ProcessStartInfo(file, args); start.WorkingDirectory = workingDirectory; start.UseShellExecute = true; Process.Start(start);
    }

    private static string Quote(string value) { return "\"" + value + "\""; }

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Auto)]
    private static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint msg, IntPtr wParam, string lParam, uint flags, uint timeout, out IntPtr result);
}
