const assert = require("node:assert/strict");
const path = require("node:path");
const { after, afterEach, before, beforeEach, describe, it } = require("node:test");
const { setImmediate } = require("node:timers/promises");
const temp = require("./helpers/temp");
const fs = require("../lib/fs-plus");

async function callbackArguments(start) {
  let calls = 0;
  const args = await new Promise((resolve) => {
    start((...values) => {
      calls++;
      resolve(values);
    });
  });
  await setImmediate();
  assert.equal(calls, 1);
  return args;
}

function treeFixture() {
  const root = temp.mkdirSync("tree-");
  fs.writeFileSync(path.join(root, "dir", "nested.txt"), "");
  fs.writeFileSync(path.join(root, "top.txt"), "");
  return root;
}

describe("fs", function () {
  const fixturesDir = temp.mkdirSync("fixtures-");
  const sampleFile = path.join(fixturesDir, "sample.js");
  const linkToSampleFile = path.join(fixturesDir, "link-to-sample.js");
  before(() => {
    fs.cpSync(path.join(__dirname, "fixtures"), fixturesDir, { recursive: true });
    fs.symlinkSync(sampleFile, linkToSampleFile, "junction");
  });
  after(() => {
    if (fs.isSymbolicLinkSync(linkToSampleFile)) fs.unlinkSync(linkToSampleFile);
  });

  describe(".isFileSync(path)", function () {
    it("returns true with a file path", function () {
      return assert.equal(fs.isFileSync(path.join(fixturesDir, "sample.js")), true);
    });
    it("returns false with a directory path", function () {
      return assert.equal(fs.isFileSync(fixturesDir), false);
    });
    it("returns false with a non-existent path", function () {
      assert.equal(fs.isFileSync(path.join(fixturesDir, "non-existent")), false);
      return assert.equal(fs.isFileSync(null), false);
    });
  });
  describe(".isSymbolicLinkSync(path)", function () {
    it("returns true with a symbolic link path", function () {
      return assert.equal(fs.isSymbolicLinkSync(linkToSampleFile), true);
    });
    it("returns false with a file path", function () {
      return assert.equal(fs.isSymbolicLinkSync(sampleFile), false);
    });
    it("returns false with a non-existent path", function () {
      assert.equal(fs.isSymbolicLinkSync(path.join(fixturesDir, "non-existent")), false);
      assert.equal(fs.isSymbolicLinkSync(""), false);
      return assert.equal(fs.isSymbolicLinkSync(null), false);
    });
  });
  describe(".isSymbolicLink(path, callback)", function () {
    it("calls back with true for a symbolic link path", async function () {
      const [isLink] = await callbackArguments((callback) =>
        fs.isSymbolicLink(linkToSampleFile, callback),
      );
      assert.equal(isLink, true);
    });

    it("calls back with false for a file path", async function () {
      const [isLink] = await callbackArguments((callback) =>
        fs.isSymbolicLink(sampleFile, callback),
      );
      assert.equal(isLink, false);
    });

    it("calls back with false for a non-existent path", async function () {
      for (const filePath of [path.join(fixturesDir, "non-existent"), "", null]) {
        const [isLink] = await callbackArguments((callback) =>
          fs.isSymbolicLink(filePath, callback),
        );
        assert.equal(isLink, false);
      }
    });
  });

  describe(".existsSync(path)", function () {
    it("returns true when the path exists", function () {
      return assert.equal(fs.existsSync(fixturesDir), true);
    });
    it("returns false when the path doesn't exist", function () {
      assert.equal(fs.existsSync(path.join(fixturesDir, "-nope-does-not-exist")), false);
      assert.equal(fs.existsSync(""), false);
      return assert.equal(fs.existsSync(null), false);
    });
  });
  describe(".remove(pathToRemove, callback)", function () {
    let tempDir;
    beforeEach(() => {
      tempDir = temp.mkdirSync("fs-plus-");
    });

    it("removes an existing file", async function () {
      const filePath = path.join(tempDir, "existing-file");
      fs.writeFileSync(filePath, "");
      await callbackArguments((callback) => fs.remove(filePath, callback));
      assert.equal(fs.existsSync(filePath), false);
    });

    it("does nothing for a non-existent file", async function () {
      const filePath = path.join(tempDir, "non-existent-file");
      await callbackArguments((callback) => fs.remove(filePath, callback));
      assert.equal(fs.existsSync(filePath), false);
    });

    it("removes a non-empty directory", async function () {
      const directoryPath = path.join(tempDir, "subdir");
      fs.makeTreeSync(path.join(directoryPath, "subdir"));
      await callbackArguments((callback) => fs.remove(directoryPath, callback));
      assert.equal(fs.existsSync(directoryPath), false);
    });
  });

  describe(".makeTreeSync(path)", function () {
    var aPath;
    aPath = path.join(temp.dir, "a");
    beforeEach(function () {
      if (fs.existsSync(aPath)) {
        return fs.removeSync(aPath);
      }
    });
    it("creates all directories in path including any missing parent directories", function () {
      var abcPath;
      abcPath = path.join(aPath, "b", "c");
      fs.makeTreeSync(abcPath);
      return assert.ok(fs.isDirectorySync(abcPath));
    });
    it("throws an error when the provided path is a file", function () {
      var error, filePath, makeTreeError, tempDir;
      tempDir = temp.mkdirSync("fs-plus-");
      filePath = path.join(tempDir, "file.txt");
      fs.writeFileSync(filePath, "");
      assert.equal(fs.isFileSync(filePath), true);
      makeTreeError = null;
      try {
        fs.makeTreeSync(filePath);
      } catch (error1) {
        error = error1;
        makeTreeError = error;
      }
      assert.equal(makeTreeError.code, "EEXIST");
      return assert.equal(makeTreeError.path, filePath);
    });
  });
  describe(".makeTree(path)", function () {
    const aPath = path.join(temp.dir, "a");
    beforeEach(() => {
      if (fs.existsSync(aPath)) fs.removeSync(aPath);
    });

    it("creates all directories in path including any missing parent directories", async function () {
      const abcPath = path.join(aPath, "b", "c");
      const [creationError] = await callbackArguments((callback) => fs.makeTree(abcPath, callback));
      assert.equal(creationError, null);
      assert.ok(fs.isDirectorySync(abcPath));

      const [existingError] = await callbackArguments((callback) => fs.makeTree(abcPath, callback));
      assert.equal(existingError, undefined);
      assert.ok(fs.isDirectorySync(abcPath));
    });

    it("calls back with an error when the provided path is a file", async function () {
      const filePath = path.join(temp.mkdirSync("fs-plus-"), "file.txt");
      fs.writeFileSync(filePath, "");
      assert.equal(fs.isFileSync(filePath), true);

      const [error, result] = await callbackArguments((callback) =>
        fs.makeTree(filePath, callback),
      );
      assert.ok(error);
      assert.equal(result, undefined);
      assert.equal(error.code, "EEXIST");
      assert.equal(error.path, filePath);
    });
  });

  describe(".traverseTreeSync(path, onFile, onDirectory)", function () {
    it("calls fn for every path in the tree at the given path", function () {
      const paths = [];
      const onPath = (childPath) => paths.push(childPath);
      assert.equal(fs.traverseTreeSync(fixturesDir, onPath, onPath), undefined);
      assert.deepEqual(paths, fs.listTreeSync(fixturesDir));
    });

    it("does not recurse into a directory if it is pruned", function () {
      const directory = treeFixture();
      const paths = [];
      const onFile = (childPath) => paths.push(childPath);
      const onDirectory = (childPath) => path.basename(childPath) !== "dir";
      fs.traverseTreeSync(directory, onFile, onDirectory);
      assert.deepEqual(paths, [path.join(directory, "top.txt")]);
    });

    it("returns entries if path is a symlink", function () {
      const directory = treeFixture();
      const regularPath = path.join(directory, "dir");
      const symlinkPath = path.join(directory, "symlink-to-dir");
      fs.symlinkSync(regularPath, symlinkPath, "junction");

      const paths = [];
      const symlinkPaths = [];
      fs.traverseTreeSync(regularPath, (child) => paths.push(path.relative(regularPath, child)));
      fs.traverseTreeSync(symlinkPath, (child) =>
        symlinkPaths.push(path.relative(symlinkPath, child)),
      );
      assert.deepEqual(paths, ["nested.txt"]);
      assert.deepEqual(symlinkPaths, paths);
    });

    it("ignores missing symlinks", function () {
      if (process.platform !== "win32") {
        // Dir symlinks on Windows require admin
        const directory = temp.mkdirSync("symlink-in-here");
        const paths = [];
        fs.symlinkSync(path.join(directory, "source"), path.join(directory, "destination"));
        fs.traverseTreeSync(directory, (childPath) => paths.push(childPath));
        assert.equal(paths.length, 0);
      }
    });
  });

  describe(".traverseTree(path, onFile, onDirectory, onDone)", function () {
    it("calls fn for every path in the tree at the given path", async function () {
      const paths = [];
      const onPath = (childPath) => paths.push(childPath);
      await callbackArguments((done) => fs.traverseTree(fixturesDir, onPath, onPath, done));
      assert.deepEqual(paths, fs.listTreeSync(fixturesDir));
    });

    it("does not recurse into a directory if it is pruned", async function () {
      const directory = treeFixture();
      const paths = [];
      const onFile = (childPath) => paths.push(childPath);
      const onDirectory = (childPath) => path.basename(childPath) !== "dir";
      await callbackArguments((done) => fs.traverseTree(directory, onFile, onDirectory, done));
      assert.deepEqual(paths, [path.join(directory, "top.txt")]);
    });

    it("returns entries if path is a symlink", async function () {
      const directory = treeFixture();
      const regularPath = path.join(directory, "dir");
      const symlinkPath = path.join(directory, "symlink-to-dir");
      fs.symlinkSync(regularPath, symlinkPath, "junction");

      const paths = [];
      const symlinkPaths = [];
      const onPath = (child) => paths.push(path.relative(regularPath, child));
      const onSymlinkPath = (child) => symlinkPaths.push(path.relative(symlinkPath, child));
      await Promise.all([
        callbackArguments((done) => fs.traverseTree(regularPath, onPath, onPath, done)),
        callbackArguments((done) =>
          fs.traverseTree(symlinkPath, onSymlinkPath, onSymlinkPath, done),
        ),
      ]);
      assert.deepEqual(paths, ["nested.txt"]);
      assert.deepEqual(symlinkPaths, paths);
    });

    it("ignores missing symlinks", async function () {
      if (process.platform === "win32") return;
      const directory = temp.mkdirSync("symlink-in-here");
      const paths = [];
      const onPath = (childPath) => paths.push(childPath);
      fs.symlinkSync(path.join(directory, "source"), path.join(directory, "destination"));
      await callbackArguments((done) => fs.traverseTree(directory, onPath, onPath, done));
      assert.equal(paths.length, 0);
    });
  });

  describe(".md5ForPath(path)", function () {
    it("returns the MD5 hash of the file at the given path", function () {
      return assert.equal(
        fs.md5ForPath(require.resolve("./fixtures/binary-file.png")),
        "cdaad7483b17865b5f00728d189e90eb",
      );
    });
  });
  describe(".list(path, extensions)", function () {
    it("returns the absolute paths of entries within the given directory", function () {
      var paths;
      paths = fs.listSync(fixturesDir);
      assert.ok(paths.includes(path.join(fixturesDir, "css.css")));
      assert.ok(paths.includes(path.join(fixturesDir, "coffee.coffee")));
      assert.ok(paths.includes(path.join(fixturesDir, "sample.txt")));
      assert.ok(paths.includes(path.join(fixturesDir, "sample.js")));
      return assert.ok(paths.includes(path.join(fixturesDir, "binary-file.png")));
    });
    it("returns an empty array for paths that aren't directories or don't exist", function () {
      assert.deepEqual(fs.listSync(path.join(fixturesDir, "sample.js")), []);
      return assert.deepEqual(fs.listSync("/non/existent/directory"), []);
    });
    it("can filter the paths by an optional array of file extensions", function () {
      var j, len, listedPath, paths, results;
      paths = fs.listSync(fixturesDir, [".css", "coffee"]);
      assert.ok(paths.includes(path.join(fixturesDir, "css.css")));
      assert.ok(paths.includes(path.join(fixturesDir, "coffee.coffee")));
      results = [];
      for (j = 0, len = paths.length; j < len; j++) {
        listedPath = paths[j];
        results.push(assert.match(listedPath, /(css|coffee)$/));
      }
      return results;
    });
    it("returns alphabetically sorted paths (lowercase first)", function () {
      var paths, sortedPaths;
      paths = fs.listSync(fixturesDir);
      sortedPaths = [
        path.join(fixturesDir, "binary-file.png"),
        path.join(fixturesDir, "coffee.coffee"),
        path.join(fixturesDir, "css.css"),
        path.join(fixturesDir, "link-to-sample.js"),
        path.join(fixturesDir, "sample.js"),
        path.join(fixturesDir, "Sample.markdown"),
        path.join(fixturesDir, "sample.txt"),
        path.join(fixturesDir, "test.cson"),
        path.join(fixturesDir, "test.json"),
        path.join(fixturesDir, "Xample.md"),
      ];
      return assert.deepEqual(sortedPaths, paths);
    });
  });
  describe(".list(path, [extensions,] callback)", function () {
    it("calls the callback with the absolute paths of entries within the given directory", async function () {
      const [, paths] = await callbackArguments((callback) => fs.list(fixturesDir, callback));
      for (const filename of [
        "css.css",
        "coffee.coffee",
        "sample.txt",
        "sample.js",
        "binary-file.png",
      ]) {
        assert.ok(paths.includes(path.join(fixturesDir, filename)));
      }
    });

    it("can filter the paths by an optional array of file extensions", async function () {
      const [, paths] = await callbackArguments((callback) =>
        fs.list(fixturesDir, ["css", ".coffee"], callback),
      );
      assert.ok(paths.includes(path.join(fixturesDir, "css.css")));
      assert.ok(paths.includes(path.join(fixturesDir, "coffee.coffee")));
      for (const filePath of paths) assert.match(filePath, /(css|coffee)$/);
    });
  });

  describe(".absolute(relativePath)", function () {
    it("converts a leading ~ segment to the HOME directory", function () {
      var homeDir;
      homeDir = fs.getHomeDirectory();
      assert.equal(fs.absolute("~"), fs.realpathSync(homeDir));
      assert.equal(
        fs.absolute(path.join("~", "does", "not", "exist")),
        path.join(homeDir, "does", "not", "exist"),
      );
      return assert.equal(fs.absolute("~test"), "~test");
    });
  });
  describe(".getAppDataDirectory", function () {
    var originalAppData, originalHome, originalPlatform;
    originalPlatform = null;
    originalHome = null;
    originalAppData = null;
    beforeEach(function () {
      originalPlatform = process.platform;
      originalHome = process.env.HOME;
      return (originalAppData = process.env.APPDATA);
    });
    afterEach(function () {
      Object.defineProperty(process, "platform", {
        value: originalPlatform,
      });
      if (originalHome != null) {
        process.env.HOME = originalHome;
      } else {
        delete process.env.HOME;
      }
      if (originalAppData != null) {
        return (process.env.APPDATA = originalAppData);
      } else {
        return delete process.env.APPDATA;
      }
    });
    it("returns the Application Support path on Mac", function () {
      Object.defineProperty(process, "platform", {
        value: "darwin",
      });
      if (!process.env.HOME) {
        process.env.HOME = path.join(path.sep, "Users", "Buzz");
      }
      return assert.equal(
        fs.getAppDataDirectory(),
        path.join(fs.getHomeDirectory(), "Library", "Application Support"),
      );
    });
    it("returns %AppData% on Windows", function () {
      Object.defineProperty(process, "platform", {
        value: "win32",
      });
      if (!process.env.APPDATA) {
        process.env.APPDATA = "C:\\Users\\test\\AppData\\Roaming";
      }
      return assert.equal(fs.getAppDataDirectory(), process.env.APPDATA);
    });
    it("returns /var/lib on linux", function () {
      Object.defineProperty(process, "platform", {
        value: "linux",
      });
      return assert.equal(fs.getAppDataDirectory(), "/var/lib");
    });
    it("returns null on other platforms", function () {
      Object.defineProperty(process, "platform", {
        value: "foobar",
      });
      return assert.equal(fs.getAppDataDirectory(), null);
    });
  });
  describe(".getSizeSync(pathToCheck)", function () {
    it("returns the size of the file at the path", function () {
      assert.equal(fs.getSizeSync(), -1);
      assert.equal(fs.getSizeSync(""), -1);
      assert.equal(fs.getSizeSync(null), -1);
      assert.equal(fs.getSizeSync(path.join(fixturesDir, "binary-file.png")), 392);
      return assert.equal(fs.getSizeSync(path.join(fixturesDir, "does.not.exist")), -1);
    });
  });
  describe(".writeFileSync(filePath)", function () {
    it("creates any missing parent directories", function () {
      var directory, file;
      directory = temp.mkdirSync("fs-plus-");
      file = path.join(directory, "a", "b", "c.txt");
      assert.ok(!fs.existsSync(path.dirname(file)));
      fs.writeFileSync(file, "contents");
      assert.equal(fs.readFileSync(file, "utf8"), "contents");
      return assert.ok(fs.existsSync(path.dirname(file)));
    });
  });
  describe(".writeFile(filePath)", function () {
    it("creates any missing parent directories", async function () {
      const directory = temp.mkdirSync("fs-plus-");
      const file = path.join(directory, "a", "b", "c.txt");
      assert.ok(!fs.existsSync(path.dirname(file)));
      await callbackArguments((callback) => fs.writeFile(file, "contents", callback));
      assert.equal(fs.readFileSync(file, "utf8"), "contents");
      assert.ok(fs.existsSync(path.dirname(file)));
    });
  });

  describe(".copySync(sourcePath, destinationPath)", function () {
    var destination, source;
    [source, destination] = [];
    beforeEach(function () {
      source = temp.mkdirSync("fs-plus-");
      return (destination = temp.mkdirSync("fs-plus-"));
    });
    describe("with just files", function () {
      beforeEach(function () {
        fs.writeFileSync(path.join(source, "a.txt"), "a");
        return fs.copySync(source, destination);
      });
      it("copies the file", function () {
        return assert.ok(fs.isFileSync(path.join(destination, "a.txt")));
      });
    });
    describe("with folders and files", function () {
      beforeEach(function () {
        fs.writeFileSync(path.join(source, "a.txt"), "a");
        fs.makeTreeSync(path.join(source, "b"));
        return fs.copySync(source, destination);
      });
      it("copies the file and folder", function () {
        assert.ok(fs.isFileSync(path.join(destination, "a.txt")));
        return assert.ok(fs.isDirectorySync(path.join(destination, "b")));
      });
      describe("source is copied into itself", function () {
        beforeEach(function () {
          source = temp.mkdirSync("fs-plus-");
          destination = source;
          fs.writeFileSync(path.join(source, "a.txt"), "a");
          fs.makeTreeSync(path.join(source, "b"));
          return fs.copySync(source, path.join(destination, path.basename(source)));
        });
        it("copies the directory once", function () {
          assert.ok(fs.isDirectorySync(path.join(destination, path.basename(source))));
          assert.ok(fs.isDirectorySync(path.join(destination, path.basename(source), "b")));
          return assert.ok(
            !fs.isDirectorySync(
              path.join(destination, path.basename(source), path.basename(source)),
            ),
          );
        });
      });
    });
  });
  describe(".copyFileSync(sourceFilePath, destinationFilePath)", function () {
    it("copies the specified file", function () {
      var content, destinationFilePath, j, sourceFilePath;
      sourceFilePath = temp.path();
      destinationFilePath = path.join(temp.path(), "/unexisting-dir/foo.bar");
      content = "";
      for (j = 0; j < 20000; j += 1) {
        content += "ABCDE";
      }
      fs.writeFileSync(sourceFilePath, content);
      fs.copyFileSync(sourceFilePath, destinationFilePath);
      return assert.equal(
        fs.readFileSync(destinationFilePath, "utf8"),
        fs.readFileSync(sourceFilePath, "utf8"),
      );
    });
  });
  describe(".isCaseSensitive()/isCaseInsensitive()", function () {
    it("does not return the same value for both", function () {
      return assert.notEqual(fs.isCaseInsensitive(), fs.isCaseSensitive());
    });
  });
  describe(".resolve(loadPaths, pathToResolve, extensions)", function () {
    it("returns the resolved path or undefined if it does not exist", function () {
      // Search results are canonical even if the temporary directory uses an alias.
      const samplePath = fs.realpathSync(sampleFile);
      assert.equal(fs.resolve(fixturesDir, "sample.js"), samplePath);
      assert.equal(fs.resolve(fixturesDir, "sample", ["js"]), samplePath);
      assert.equal(
        fs.resolve(fixturesDir, "sample", ["abc", "txt"]),
        fs.realpathSync(path.join(fixturesDir, "sample.txt")),
      );
      assert.equal(fs.resolve(fixturesDir), fixturesDir);
      assert.equal(fs.resolve(), undefined);
      assert.equal(fs.resolve(fixturesDir, "sample", ["badext"]), undefined);
      assert.equal(fs.resolve(fixturesDir, "doesnotexist.js"), undefined);
      assert.equal(fs.resolve(fixturesDir, void 0), undefined);
      assert.equal(fs.resolve(fixturesDir, 3), undefined);
      assert.equal(fs.resolve(fixturesDir, false), undefined);
      assert.equal(fs.resolve(fixturesDir, null), undefined);
      return assert.equal(fs.resolve(fixturesDir, ""), undefined);
    });
  });
  describe(".isAbsolute(pathToCheck)", function () {
    var originalPlatform;
    originalPlatform = null;
    beforeEach(function () {
      return (originalPlatform = process.platform);
    });
    afterEach(function () {
      return Object.defineProperty(process, "platform", {
        value: originalPlatform,
      });
    });
    it("returns false when passed \\", function () {
      return assert.equal(fs.isAbsolute("\\"), false);
    });
    it("returns true when the path is absolute, false otherwise", function () {
      Object.defineProperty(process, "platform", {
        value: "win32",
      });
      assert.equal(fs.isAbsolute(), false);
      assert.equal(fs.isAbsolute(null), false);
      assert.equal(fs.isAbsolute(""), false);
      assert.equal(fs.isAbsolute("test"), false);
      assert.equal(fs.isAbsolute("a\\b"), false);
      assert.equal(fs.isAbsolute("/a/b/c"), false);
      assert.equal(fs.isAbsolute("\\\\server\\share"), true);
      assert.equal(fs.isAbsolute("C:\\Drive"), true);
      Object.defineProperty(process, "platform", {
        value: "linux",
      });
      assert.equal(fs.isAbsolute(), false);
      assert.equal(fs.isAbsolute(null), false);
      assert.equal(fs.isAbsolute(""), false);
      assert.equal(fs.isAbsolute("test"), false);
      assert.equal(fs.isAbsolute("a/b"), false);
      assert.equal(fs.isAbsolute("\\\\server\\share"), false);
      assert.equal(fs.isAbsolute("C:\\Drive"), false);
      assert.equal(fs.isAbsolute("/"), true);
      return assert.equal(fs.isAbsolute("/a/b/c"), true);
    });
  });
  describe(".normalize(pathToNormalize)", function () {
    it("normalizes the path", function () {
      assert.equal(fs.normalize(), null);
      assert.equal(fs.normalize(null), null);
      assert.equal(fs.normalize(true), "true");
      assert.equal(fs.normalize(""), ".");
      assert.equal(fs.normalize(3), "3");
      assert.equal(fs.normalize("a"), "a");
      assert.equal(fs.normalize("a/b/c/../d"), path.join("a", "b", "d"));
      assert.equal(fs.normalize("./a"), "a");
      assert.equal(fs.normalize("~"), fs.getHomeDirectory());
      return assert.equal(fs.normalize("~/foo"), path.join(fs.getHomeDirectory(), "foo"));
    });
  });
  describe(".tildify(pathToTildify)", function () {
    it("tildifys the path on Linux and macOS", function () {
      var fixture, home;
      if (process.platform === "win32") {
        return;
      }
      home = fs.getHomeDirectory();
      assert.equal(fs.tildify(home), "~");
      assert.equal(fs.tildify(path.join(home, "foo")), "~/foo");
      fixture = path.join("foo", home);
      assert.equal(fs.tildify(fixture), fixture);
      fixture = path.resolve(`${home}foo`, "tildify");
      assert.equal(fs.tildify(fixture), fixture);
      return assert.equal(fs.tildify("foo"), "foo");
    });
    it("does not tildify if home is unset", function ({ mock }) {
      var fixture, home;
      if (process.platform === "win32") {
        return;
      }
      home = fs.getHomeDirectory();
      mock.method(fs, "getHomeDirectory", () => undefined);
      fixture = path.join(home, "foo");
      return assert.equal(fs.tildify(fixture), fixture);
    });
    it("doesn't change URLs or paths not tildified", function () {
      var pathToLeaveAlone, urlToLeaveAlone;
      urlToLeaveAlone = "https://example.com/something/fun?abc";
      assert.equal(fs.tildify(urlToLeaveAlone), urlToLeaveAlone);
      pathToLeaveAlone = "/Library/Support/Lumine/State";
      return assert.equal(fs.tildify(pathToLeaveAlone), pathToLeaveAlone);
    });
  });
  describe(".move", function () {
    let tempDir;
    beforeEach(() => {
      tempDir = temp.mkdirSync("fs-plus-");
    });

    it("calls back with an error if the source does not exist", async function () {
      const directoryPath = path.join(tempDir, "subdir");
      const newDirectoryPath = path.join(tempDir, "subdir2", "subdir2");
      const [error] = await callbackArguments((callback) =>
        fs.move(directoryPath, newDirectoryPath, callback),
      );
      assert.ok(error);
      assert.equal(error.code, "ENOENT");
    });

    it("creates the target's parent directories when they are missing", async function () {
      const filePath = path.join(tempDir, "file.txt");
      fs.writeFileSync(filePath, "contents");
      const newFilePath = path.join(tempDir, "one", "two", "file.txt");
      const [error] = await callbackArguments((callback) =>
        fs.move(filePath, newFilePath, callback),
      );
      assert.ok(!error);
      assert.equal(fs.readFileSync(newFilePath, "utf8"), "contents");
      assert.equal(fs.existsSync(filePath), false);
    });

    it("calls back with an error if the target already exists", async function () {
      const directoryPath = path.join(tempDir, "subdir");
      const newDirectoryPath = path.join(tempDir, "subdir2");
      fs.mkdirSync(directoryPath);
      fs.mkdirSync(newDirectoryPath);
      const [error] = await callbackArguments((callback) =>
        fs.move(directoryPath, newDirectoryPath, callback),
      );
      assert.ok(error);
      assert.equal(error.code, "EEXIST");
    });

    it("renames if the target just has different letter casing", async function () {
      const directoryPath = path.join(tempDir, "subdir");
      fs.mkdirSync(directoryPath);
      const newDirectoryPath = path.join(tempDir, "SUBDIR");
      await callbackArguments((callback) => fs.move(directoryPath, newDirectoryPath, callback));
      // If the filesystem is case-insensitive, the old directory should still exist.
      assert.equal(fs.existsSync(directoryPath), fs.isCaseInsensitive());
      assert.equal(fs.existsSync(newDirectoryPath), true);
    });

    it("renames to a target with an existent parent directory", async function () {
      const directoryPath = path.join(tempDir, "subdir");
      fs.mkdirSync(directoryPath);
      const newDirectoryPath = path.join(tempDir, "subdir2");
      await callbackArguments((callback) => fs.move(directoryPath, newDirectoryPath, callback));
      assert.equal(fs.existsSync(directoryPath), false);
      assert.equal(fs.existsSync(newDirectoryPath), true);
    });

    it("renames to a target with a non-existent parent directory", async function () {
      const directoryPath = path.join(tempDir, "subdir");
      fs.mkdirSync(directoryPath);
      const newDirectoryPath = path.join(tempDir, "subdir2", "subdir2");
      await callbackArguments((callback) => fs.move(directoryPath, newDirectoryPath, callback));
      assert.equal(fs.existsSync(directoryPath), false);
      assert.equal(fs.existsSync(newDirectoryPath), true);
    });

    it("renames files", async function () {
      const filePath = path.join(tempDir, "subdir");
      fs.writeFileSync(filePath, "");
      const newFilePath = path.join(tempDir, "subdir2");
      await callbackArguments((callback) => fs.move(filePath, newFilePath, callback));
      assert.equal(fs.existsSync(filePath), false);
      assert.equal(fs.existsSync(newFilePath), true);
    });
  });

  describe(".moveSync", function () {
    var tempDir;
    tempDir = null;
    beforeEach(function () {
      return (tempDir = temp.mkdirSync("fs-plus-"));
    });
    it("throws an error if the source does not exist", function () {
      var directoryPath, newDirectoryPath;
      directoryPath = path.join(tempDir, "subdir");
      newDirectoryPath = path.join(tempDir, "subdir2", "subdir2");
      return assert.throws(function () {
        return fs.moveSync(directoryPath, newDirectoryPath);
      });
    });
    it("throws an error if the target already exists", function () {
      var directoryPath, newDirectoryPath;
      directoryPath = path.join(tempDir, "subdir");
      fs.mkdirSync(directoryPath);
      newDirectoryPath = path.join(tempDir, "subdir2");
      fs.mkdirSync(newDirectoryPath);
      return assert.throws(function () {
        return fs.moveSync(directoryPath, newDirectoryPath);
      });
    });
    it("renames if the target just has different letter casing", function () {
      var directoryPath, newDirectoryPath;
      directoryPath = path.join(tempDir, "subdir");
      fs.mkdirSync(directoryPath);
      newDirectoryPath = path.join(tempDir, "SUBDIR");
      fs.moveSync(directoryPath, newDirectoryPath);
      // If the filesystem is case-insensitive, the old directory should still exist.
      assert.equal(fs.existsSync(directoryPath), fs.isCaseInsensitive());
      return assert.equal(fs.existsSync(newDirectoryPath), true);
    });
    it("renames to a target with an existent parent directory", function () {
      var directoryPath, newDirectoryPath;
      directoryPath = path.join(tempDir, "subdir");
      fs.mkdirSync(directoryPath);
      newDirectoryPath = path.join(tempDir, "subdir2");
      fs.moveSync(directoryPath, newDirectoryPath);
      assert.equal(fs.existsSync(directoryPath), false);
      return assert.equal(fs.existsSync(newDirectoryPath), true);
    });
    it("renames to a target with a non-existent parent directory", function () {
      var directoryPath, newDirectoryPath;
      directoryPath = path.join(tempDir, "subdir");
      fs.mkdirSync(directoryPath);
      newDirectoryPath = path.join(tempDir, "subdir2/subdir2");
      fs.moveSync(directoryPath, newDirectoryPath);
      assert.equal(fs.existsSync(directoryPath), false);
      return assert.equal(fs.existsSync(newDirectoryPath), true);
    });
    it("renames files", function () {
      var filePath, newFilePath;
      filePath = path.join(tempDir, "subdir");
      fs.writeFileSync(filePath, "");
      newFilePath = path.join(tempDir, "subdir2");
      fs.moveSync(filePath, newFilePath);
      assert.equal(fs.existsSync(filePath), false);
      return assert.equal(fs.existsSync(newFilePath), true);
    });
  });
  describe(".isBinaryExtension", function () {
    it("returns true for a recognized binary file extension", function () {
      return assert.equal(fs.isBinaryExtension(".DS_Store"), true);
    });
    it("returns false for non-binary file extension", function () {
      return assert.equal(fs.isBinaryExtension(".bz2"), false);
    });
    it("returns true for an uppercase binary file extension", function () {
      return assert.equal(fs.isBinaryExtension(".EXE"), true);
    });
  });
  describe(".isCompressedExtension", function () {
    it("returns true for a recognized compressed file extension", function () {
      return assert.equal(fs.isCompressedExtension(".bz2"), true);
    });
    it("returns false for non-compressed file extension", function () {
      return assert.equal(fs.isCompressedExtension(".jpg"), false);
    });
  });
  describe(".isImageExtension", function () {
    it("returns true for a recognized image file extension", function () {
      return assert.equal(fs.isImageExtension(".jpg"), true);
    });
    it("returns false for non-image file extension", function () {
      return assert.equal(fs.isImageExtension(".bz2"), false);
    });
  });
  describe(".isMarkdownExtension", function () {
    it("returns true for a recognized Markdown file extension", function () {
      return assert.equal(fs.isMarkdownExtension(".md"), true);
    });
    it("returns false for non-Markdown file extension", function () {
      return assert.equal(fs.isMarkdownExtension(".bz2"), false);
    });
    it("returns true for a recognised Markdown file extension with unusual capitalisation", function () {
      return assert.equal(fs.isMarkdownExtension(".MaRKdOwN"), true);
    });
  });
  describe(".isPdfExtension", function () {
    it("returns true for a recognized PDF file extension", function () {
      return assert.equal(fs.isPdfExtension(".pdf"), true);
    });
    it("returns false for non-PDF file extension", function () {
      return assert.equal(fs.isPdfExtension(".bz2"), false);
    });
    it("returns true for an uppercase PDF file extension", function () {
      return assert.equal(fs.isPdfExtension(".PDF"), true);
    });
  });
  describe(".isReadmePath", function () {
    it("returns true for a recognized README path", function () {
      return assert.equal(fs.isReadmePath("./path/to/README.md"), true);
    });
    it("returns false for non README path", function () {
      return assert.equal(fs.isReadmePath("./path/foo.txt"), false);
    });
  });

  // The module is a proxy over node's fs plus its own additions. Reads and
  // writes were the only traps it answered, so it reported no own properties at
  // all -- and a spy library, asking that question to decide how to put a method
  // back, concluded the method was inherited and "restored" it by deleting an
  // override the proxy target never held. The double survived the spec that
  // installed it and every later caller got it.
  describe("property reflection", function () {
    it("reports its own and node's methods as own properties", function () {
      assert.equal(Object.hasOwn(fs, "isFileSync"), true);
      assert.equal(Object.hasOwn(fs, "readFileSync"), true);
      assert.ok(Object.keys(fs).includes("isFileSync"));
      assert.ok(Object.keys(fs).includes("readFileSync"));
      assert.equal("isFileSync" in fs, true);
      assert.equal("nothingDefinesThis" in fs, false);
    });

    it("describes a method with a configurable, writable descriptor", function () {
      var descriptor = Object.getOwnPropertyDescriptor(fs, "existsSync");
      assert.equal(typeof descriptor.value, "function");
      assert.equal(descriptor.writable, true);
      assert.equal(descriptor.configurable, true);
    });

    it("takes a replaced method back off again", function () {
      var original = fs.existsSync;
      var replacement = function () {
        return "replaced";
      };

      fs.existsSync = replacement;
      assert.equal(fs.existsSync, replacement);

      fs.existsSync = original;
      assert.equal(fs.existsSync, original);
      assert.equal(fs.existsSync(__filename), true);
    });

    it("drops a property that is deleted again", function () {
      fs.aPropertyNothingElseDefines = 1;
      assert.equal(Object.hasOwn(fs, "aPropertyNothingElseDefines"), true);

      delete fs.aPropertyNothingElseDefines;
      assert.equal(Object.hasOwn(fs, "aPropertyNothingElseDefines"), false);
      assert.equal(fs.aPropertyNothingElseDefines, undefined);
    });
  });
});
